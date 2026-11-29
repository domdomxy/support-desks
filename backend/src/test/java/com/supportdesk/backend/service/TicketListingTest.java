package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.TicketDetails;
import com.supportdesk.backend.dto.TicketPage;
import com.supportdesk.backend.repository.TicketRepository;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.security.PasswordHasher;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class TicketListingTest {

    @Autowired TicketService service;
    @Autowired TicketRepository tickets;
    @Autowired UserRepository users;
    @Autowired PasswordHasher hasher;

    @Test
    void pagesAreNewestFirstAndThePageNumberIsBroughtBackIntoRange() {
        User amira = newUser(Role.USER);
        AuthUser caller = new AuthUser(amira.getId(), Role.USER);
        List<Ticket> created = new ArrayList<>();
        for (int i = 1; i <= 25; i++) {
            created.add(newTicket(amira, "Ticket number " + i, "Something is wrong"));
        }

        TicketPage first = list(caller, false, null, 0, 10);
        assertEquals(10, first.items().size());
        assertEquals(25, first.totalItems());
        assertEquals(3, first.totalPages());
        assertEquals(created.get(24).getId(), first.items().get(0).getId());

        TicketPage last = list(caller, false, null, 2, 10);
        assertEquals(5, last.items().size());
        assertEquals(created.get(0).getId(), last.items().get(4).getId());

        TicketPage pastTheEnd = list(caller, false, null, 9, 10);
        assertEquals(2, pastTheEnd.page());
        assertEquals(5, pastTheEnd.items().size());

        assertEquals(100, list(caller, false, null, 0, 100_000).size()); // the page size is capped
        assertEquals(1, list(caller, false, null, -3, 0).size());
    }

    @Test
    void searchLooksInTheTitleTheDescriptionAndTheTicketNumber() {
        User amira = newUser(Role.USER);
        AuthUser caller = new AuthUser(amira.getId(), Role.USER);
        Ticket printer = newTicket(amira, "Printer broken", "Nothing comes out");
        Ticket invoice = newTicket(amira, "Question", "Where is my INVOICE for March?");

        assertEquals(List.of(printer.getId()), ids(list(caller, false, "printer", 0, 10)));
        assertEquals(List.of(invoice.getId()), ids(list(caller, false, "  invoice ", 0, 10)));
        assertEquals(List.of(invoice.getId()), ids(list(caller, false, "#" + invoice.getId(), 0, 10)));
        assertTrue(ids(list(caller, false, String.valueOf(invoice.getId()), 0, 10)).contains(invoice.getId())); // the bare number works too
        assertEquals(2, list(caller, false, "", 0, 10).totalItems());
        assertEquals(0, list(caller, false, "nothing like this", 0, 10).totalItems());
    }

    @Test
    void anAdminsArchiveAndAUsersArchiveAreIndependent() {
        User amira = newUser(Role.USER);
        User support = newUser(Role.ADMIN);
        AuthUser owner = new AuthUser(amira.getId(), Role.USER);
        AuthUser admin = new AuthUser(support.getId(), Role.ADMIN);
        String unique = "Router " + UUID.randomUUID();
        Ticket ticket = newTicket(amira, unique, "The router restarts every hour");

        // the admin archives it: gone from the admins' active list, still active for its owner
        service.archive(admin, ticket.getId(), true);
        assertTrue(ids(list(admin, false, unique, 0, 10)).isEmpty());
        assertEquals(List.of(ticket.getId()), ids(list(admin, true, unique, 0, 10)));
        assertEquals(List.of(ticket.getId()), ids(list(owner, false, unique, 0, 10)));

        // the owner archives it too, then the admin brings it back: the owner's archive is untouched
        service.archive(owner, ticket.getId(), true);
        service.archive(admin, ticket.getId(), false);
        assertEquals(List.of(ticket.getId()), ids(list(admin, false, unique, 0, 10)));
        assertTrue(ids(list(owner, false, unique, 0, 10)).isEmpty());
        assertEquals(List.of(ticket.getId()), ids(list(owner, true, unique, 0, 10)));
    }

    @Test
    void theAdminsHousekeepingIsOnlyInTheHistoryTheAdminsSee() {
        User amira = newUser(Role.USER);
        User support = newUser(Role.ADMIN);
        AuthUser owner = new AuthUser(amira.getId(), Role.USER);
        AuthUser admin = new AuthUser(support.getId(), Role.ADMIN);
        Ticket ticket = newTicket(amira, "Keyboard " + UUID.randomUUID(), "Some keys do not work");

        service.archive(admin, ticket.getId(), true);

        TicketDetails seenByAdmin = service.details(admin, ticket.getId());
        TicketDetails seenByOwner = service.details(owner, ticket.getId());
        assertTrue(seenByAdmin.history().stream().anyMatch(h -> h.getAction().equals("ADMIN_ARCHIVED")));
        assertFalse(seenByOwner.history().stream().anyMatch(h -> h.getAction().startsWith("ADMIN_")));
    }

    private TicketPage list(AuthUser caller, boolean archived, String search, int page, int size) {
        return service.list(caller, null, null, null, archived, search, page, size);
    }

    private static List<Long> ids(TicketPage page) {
        List<Long> ids = new ArrayList<>();
        for (Ticket ticket : page.items()) {
            ids.add(ticket.getId());
        }
        return ids;
    }

    private User newUser(Role role) {
        String email = UUID.randomUUID() + "@example.com";
        return users.save(new User("Test " + role, email, hasher.hash("Secret12345!"), role));
    }

    private Ticket newTicket(User owner, String title, String description) {
        Ticket ticket = new Ticket();
        ticket.setOwnerId(owner.getId());
        ticket.setRequesterName(owner.getName());
        ticket.setRequesterEmail(owner.getEmail());
        ticket.setTitle(title);
        ticket.setDescription(description);
        ticket.setStatus(Status.NEW);
        ticket.setPriority(Priority.MEDIUM);
        return tickets.save(ticket);
    }
}
