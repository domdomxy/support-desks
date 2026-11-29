package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.TicketMessage;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.CreateMessageRequest;
import com.supportdesk.backend.dto.CreateTicketRequest;
import com.supportdesk.backend.dto.TicketDetails;
import com.supportdesk.backend.dto.TicketPage;
import com.supportdesk.backend.exception.ConflictException;
import com.supportdesk.backend.repository.CategoryRepository;
import com.supportdesk.backend.repository.NotificationRepository;
import com.supportdesk.backend.repository.TicketMessageRepository;
import com.supportdesk.backend.repository.TicketRepository;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.security.PasswordHasher;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** What happens to a ticket when its requester deletes it: the admins keep it, in their archive, read-only. */
@SpringBootTest
class TicketDeletedByOwnerTest {

    @Autowired TicketService service;
    @Autowired TicketRepository tickets;
    @Autowired TicketMessageRepository messages;
    @Autowired NotificationRepository notificationRepository;
    @Autowired AuditService audit;
    @Autowired NotificationService notifications;
    @Autowired UserRepository users;
    @Autowired CategoryRepository categories;
    @Autowired PasswordHasher hasher;

    @Test
    void deletingATicketMovesItToTheAdminsArchiveByItself() {
        User amira = newUser(Role.USER);
        AuthUser owner = asAuthUser(amira);
        AuthUser admin = asAuthUser(newUser(Role.ADMIN));
        String unique = "Scanner " + UUID.randomUUID();
        Ticket ticket = createTicket(owner, unique, "The scanner makes a grinding noise");
        assertEquals(List.of(ticket.getId()), ids(list(admin, false, unique)));

        service.deleteForOwner(owner, ticket.getId());

        assertTrue(ids(list(admin, false, unique)).isEmpty(), "gone from the admins' active list");
        assertEquals(List.of(ticket.getId()), ids(list(admin, true, unique)), "in the admins' archive");
        assertTrue(ids(list(owner, false, unique)).isEmpty());
        assertTrue(ids(list(owner, true, unique)).isEmpty());
        assertTrue(tickets.findById(ticket.getId()).orElseThrow().isArchivedByAdmin());
    }

    @Test
    void ticketsDeletedBeforeTheArchiveFlagExistedAreInTheArchiveToo() {
        User amira = newUser(Role.USER);
        AuthUser admin = asAuthUser(newUser(Role.ADMIN));
        String unique = "Monitor " + UUID.randomUUID();
        Ticket old = createTicket(asAuthUser(amira), unique, "The monitor flickers");
        old.setDeletedByOwner(true); // as an older version of the app left it: deleted, but not flagged
        old.setArchivedByAdmin(false);
        tickets.save(old);

        assertTrue(ids(list(admin, false, unique)).isEmpty());
        assertEquals(List.of(old.getId()), ids(list(admin, true, unique)));
    }

    @Test
    void anAdminCanOnlyReadADeletedTicket() {
        User amira = newUser(Role.USER);
        AuthUser owner = asAuthUser(amira);
        AuthUser admin = asAuthUser(newUser(Role.ADMIN));
        Ticket ticket = createTicket(owner, "Dock " + UUID.randomUUID(), "The docking station disconnects");
        service.addMessage(owner, ticket.getId(), new CreateMessageRequest("It happens every few minutes"));
        service.deleteForOwner(owner, ticket.getId());
        Long id = ticket.getId();

        assertThrows(ConflictException.class, () -> service.changeStatus(admin, id, Status.IN_PROGRESS));
        assertThrows(ConflictException.class, () -> service.changePriority(admin, id, Priority.HIGH));
        assertThrows(ConflictException.class, () -> service.archive(admin, id, false));
        assertThrows(ConflictException.class, () -> service.archive(admin, id, true));
        assertThrows(ConflictException.class,
                () -> service.addMessage(admin, id, new CreateMessageRequest("Looking into it")));

        Ticket unchanged = tickets.findById(id).orElseThrow();
        assertEquals(Status.NEW, unchanged.getStatus());
        assertEquals(ticket.getPriority(), unchanged.getPriority());
        assertTrue(unchanged.isArchivedByAdmin(), "still in the archive: it cannot be brought back");
        assertEquals(1, messages.findByTicketIdOrderByCreatedAtAscIdAsc(id).size());
    }

    @Test
    void theAdminStillSeesTheTicketItsHistoryAndItsConversation() {
        User amira = newUser(Role.USER);
        AuthUser owner = asAuthUser(amira);
        AuthUser admin = asAuthUser(newUser(Role.ADMIN));
        Ticket ticket = createTicket(owner, "Cable " + UUID.randomUUID(), "The network cable is too short");
        service.addMessage(owner, ticket.getId(), new CreateMessageRequest("Please send a longer one"));
        service.deleteForOwner(owner, ticket.getId());

        TicketDetails details = service.details(admin, ticket.getId());
        assertTrue(details.ticket().isDeletedByOwner());
        assertTrue(details.allowedTransitions().isEmpty(), "no status buttons for the admin");
        assertTrue(details.history().stream().anyMatch(h -> h.getAction().equals("DELETED_BY_OWNER")));

        List<TicketMessage> conversation = service.messagesOf(admin, ticket.getId());
        assertEquals(1, conversation.size());
        assertEquals("Please send a longer one", conversation.get(0).getBody());
    }

    @Test
    void theAutomaticChecksLeaveADeletedTicketAlone() {
        User adminUser = newUser(Role.ADMIN);
        AuthUser owner = asAuthUser(newUser(Role.USER));
        Ticket deleted = createTicket(owner, "Forgotten and deleted " + UUID.randomUUID(), "Cannot export a report");
        Ticket control = createTicket(owner, "Forgotten " + UUID.randomUUID(), "Cannot export another report");
        for (Ticket t : List.of(deleted, control)) {
            t.setLastActivityAt(Instant.now().minus(30, ChronoUnit.HOURS));
            tickets.save(t);
        }
        service.deleteForOwner(owner, deleted.getId());

        new TicketLifecycleService(tickets, messages, audit, notifications,
                Clock.fixed(Instant.now(), ZoneOffset.UTC), true, 24, 72, 120).processLifecycle();

        Ticket frozen = tickets.findById(deleted.getId()).orElseThrow();
        assertEquals(deleted.getPriority(), frozen.getPriority());
        assertNull(frozen.getEscalatedAt());
        assertFalse(notificationRepository.findTop50ByRecipientIdOrderByCreatedAtDescIdDesc(adminUser.getId()).stream()
                .anyMatch(n -> n.getTicketId().equals(deleted.getId()) && n.getMessage().contains("waiting in New")));
        // the job did run: the ticket that was not deleted was escalated
        assertNotNull(tickets.findById(control.getId()).orElseThrow().getEscalatedAt());
    }

    private TicketPage list(AuthUser caller, boolean archived, String search) {
        return service.list(caller, null, null, null, archived, search, 0, 10);
    }

    private static List<Long> ids(TicketPage page) {
        return page.items().stream()
                .filter(ticket -> ticket != null)
                .map(ticket -> ticket.getId())
                .toList();
    }

    private Ticket createTicket(AuthUser owner, String title, String description) {
        Long categoryId = categories.findByNameIgnoreCase("Technical").orElseThrow().getId();
        return service.create(owner, new CreateTicketRequest(title, description, categoryId));
    }

    private User newUser(Role role) {
        return users.save(new User("Test " + role, UUID.randomUUID() + "@example.com", hasher.hash("Secret12345!"), role));
    }

    private static AuthUser asAuthUser(User user) {
        return new AuthUser(user.getId(), user.getRole());
    }
}
