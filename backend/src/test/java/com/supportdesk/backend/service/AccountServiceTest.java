package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Notification;
import com.supportdesk.backend.domain.NotificationType;
import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.TicketHistory;
import com.supportdesk.backend.domain.TicketMessage;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.exception.ForbiddenException;
import com.supportdesk.backend.repository.NotificationRepository;
import com.supportdesk.backend.repository.TicketHistoryRepository;
import com.supportdesk.backend.repository.TicketMessageRepository;
import com.supportdesk.backend.repository.TicketRepository;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.security.PasswordHasher;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class AccountServiceTest {

    private static final String PASSWORD = "Secret12345!";

    @Autowired AccountService accounts;
    @Autowired UserRepository users;
    @Autowired TicketRepository tickets;
    @Autowired TicketMessageRepository messages;
    @Autowired TicketHistoryRepository history;
    @Autowired NotificationRepository notifications;
    @Autowired PasswordHasher hasher;

    @Test
    void deletingAnAccountRemovesItsTicketsAndEverythingAttachedToThem() {
        User amira = newUser(Role.USER);
        User admin = newUser(Role.ADMIN);
        Ticket first = newTicket(amira);
        Ticket second = newTicket(amira);
        second.setDeletedByOwner(true); // hidden from the owner, but still theirs
        tickets.save(second);
        for (Ticket t : List.of(first, second)) {
            messages.save(new TicketMessage(t.getId(), amira, "Hello"));
            messages.save(new TicketMessage(t.getId(), admin, "Hi, how can we help?"));
            history.save(new TicketHistory(t.getId(), "CREATED", "created"));
            notifications.save(new Notification(admin.getId(), t.getId(), NotificationType.TICKET_CREATED, "New ticket"));
        }
        notifications.save(new Notification(amira.getId(), first.getId(), NotificationType.STATUS_CHANGED, "Moved"));

        accounts.deleteAccount(new AuthUser(amira.getId(), Role.USER), PASSWORD);

        assertFalse(users.existsById(amira.getId()));
        assertTrue(tickets.findIdsByOwnerId(amira.getId()).isEmpty());
        for (Ticket t : List.of(first, second)) {
            assertTrue(messages.findByTicketIdOrderByCreatedAtAscIdAsc(t.getId()).isEmpty());
            assertTrue(history.findByTicketIdOrderByCreatedAtAscIdAsc(t.getId()).isEmpty());
        }
        assertTrue(notifications.findTop50ByRecipientIdOrderByCreatedAtDescIdDesc(admin.getId()).stream()
                .noneMatch(n -> n.getTicketId().equals(first.getId()) || n.getTicketId().equals(second.getId())));
        assertEquals(0, notifications.countByRecipientIdAndSeenFalse(amira.getId()));
        assertTrue(users.existsById(admin.getId()));
    }

    @Test
    void otherUsersKeepTheirTickets() {
        User amira = newUser(Role.USER);
        User youssef = newUser(Role.USER);
        Ticket mine = newTicket(amira);
        Ticket theirs = newTicket(youssef);
        messages.save(new TicketMessage(theirs.getId(), youssef, "Still here"));

        accounts.deleteAccount(new AuthUser(amira.getId(), Role.USER), PASSWORD);

        assertTrue(tickets.findById(mine.getId()).isEmpty());
        assertTrue(tickets.findById(theirs.getId()).isPresent());
        assertEquals(1, messages.findByTicketIdOrderByCreatedAtAscIdAsc(theirs.getId()).size());
        assertTrue(users.existsById(youssef.getId()));
    }

    @Test
    void aWrongPasswordDeletesNothing() {
        User amira = newUser(Role.USER);
        Ticket ticket = newTicket(amira);

        assertThrows(ForbiddenException.class,
                () -> accounts.deleteAccount(new AuthUser(amira.getId(), Role.USER), "wrong-password"));

        assertTrue(users.existsById(amira.getId()));
        assertTrue(tickets.findById(ticket.getId()).isPresent());
    }

    @Test
    void adminAccountsCannotBeDeleted() {
        User admin = newUser(Role.ADMIN);

        assertThrows(ForbiddenException.class,
                () -> accounts.deleteAccount(new AuthUser(admin.getId(), Role.ADMIN), PASSWORD));

        assertTrue(users.existsById(admin.getId()));
    }

    private User newUser(Role role) {
        String email = UUID.randomUUID() + "@example.com";
        return users.save(new User("Test " + role, email, hasher.hash(PASSWORD), role));
    }

    private Ticket newTicket(User owner) {
        Ticket ticket = new Ticket();
        ticket.setOwnerId(owner.getId());
        ticket.setRequesterName(owner.getName());
        ticket.setRequesterEmail(owner.getEmail());
        ticket.setTitle("Printer broken");
        ticket.setDescription("It does not print");
        ticket.setStatus(Status.NEW);
        ticket.setPriority(Priority.MEDIUM);
        return tickets.save(ticket);
    }
}
