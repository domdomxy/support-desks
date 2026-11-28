package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.NotificationType;
import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.TicketMessage;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.CreateMessageRequest;
import com.supportdesk.backend.dto.CreateTicketRequest;
import com.supportdesk.backend.repository.CategoryRepository;
import com.supportdesk.backend.repository.NotificationRepository;
import com.supportdesk.backend.repository.TicketMessageRepository;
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
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class AutomatedMessagesTest {

    @Autowired TicketService ticketService;
    @Autowired UserRepository users;
    @Autowired CategoryRepository categories;
    @Autowired TicketMessageRepository messages;
    @Autowired NotificationRepository notifications;
    @Autowired PasswordHasher hasher;

    @Test
    void aNewTicketStartsWithAnAutomatedMessageAndNobodyIsNotifiedAboutThatMessage() {
        User admin = newUser(Role.ADMIN);
        AuthUser owner = asAuthUser(newUser(Role.USER));

        Ticket ticket = createTicket(owner);

        List<TicketMessage> thread = messages.findByTicketIdOrderByCreatedAtAscIdAsc(ticket.getId());
        assertEquals(1, thread.size());
        assertTrue(thread.get(0).isAutomated());
        assertEquals(TicketService.RECEIVED_TEXT, thread.get(0).getBody());

        // the ticket notifies the admins once, as before; the automated message adds nothing on top
        long forThisTicket = notifications.findTop50ByRecipientIdOrderByCreatedAtDescIdDesc(admin.getId()).stream()
                .filter(n -> n.getTicketId().equals(ticket.getId()))
                .count();
        assertEquals(1, forThisTicket);
        assertTrue(notifications.findTop50ByRecipientIdOrderByCreatedAtDescIdDesc(admin.getId()).stream()
                .noneMatch(n -> n.getType() == NotificationType.NEW_MESSAGE));
    }

    @Test
    void closingATicketAddsAnAutomatedMessageButOtherChangesDoNot() {
        AuthUser owner = asAuthUser(newUser(Role.USER));
        AuthUser admin = asAuthUser(newUser(Role.ADMIN));
        Ticket ticket = createTicket(owner);

        ticketService.changeStatus(admin, ticket.getId(), Status.IN_PROGRESS);
        ticketService.addMessage(admin, ticket.getId(), new CreateMessageRequest("Looking into it"));
        assertEquals(2, messages.findByTicketIdOrderByCreatedAtAscIdAsc(ticket.getId()).size());

        ticketService.changeStatus(admin, ticket.getId(), Status.RESOLVED);
        assertEquals(2, messages.findByTicketIdOrderByCreatedAtAscIdAsc(ticket.getId()).size());

        ticketService.changeStatus(admin, ticket.getId(), Status.CLOSED);
        List<TicketMessage> thread = messages.findByTicketIdOrderByCreatedAtAscIdAsc(ticket.getId());
        assertEquals(3, thread.size());
        assertTrue(thread.get(0).isAutomated());  // received
        assertFalse(thread.get(1).isAutomated()); // the admin's own message
        assertTrue(thread.get(2).isAutomated());  // closed
        assertEquals(TicketService.CLOSED_TEXT, thread.get(2).getBody());
    }

    private Ticket createTicket(AuthUser owner) {
        Long categoryId = categories.findByNameIgnoreCase("Technical").orElseThrow().getId();
        return ticketService.create(owner,
                new CreateTicketRequest("Printer is broken", "It does not print anything at all", categoryId));
    }

    private User newUser(Role role) {
        return users.save(new User("Test " + role, UUID.randomUUID() + "@example.com", hasher.hash("Secret12345!"), role));
    }

    private static AuthUser asAuthUser(User user) {
        return new AuthUser(user.getId(), user.getRole());
    }
}
