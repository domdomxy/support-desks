package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.TicketMessage;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.CreateMessageRequest;
import com.supportdesk.backend.dto.CreateTicketRequest;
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
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class TicketLifecycleAndTriageTest {

    @Autowired TicketService ticketService;
    @Autowired TicketRepository tickets;
    @Autowired TicketMessageRepository messages;
    @Autowired AuditService audit;
    @Autowired NotificationService notifications;
    @Autowired NotificationRepository notificationRepository;
    @Autowired UserRepository users;
    @Autowired CategoryRepository categories;
    @Autowired PasswordHasher hasher;

    @Test
    void adminReplyAutomaticallyMovesNewTicketToInProgress() {
        AuthUser owner = asAuthUser(newUser(Role.USER));
        AuthUser admin = asAuthUser(newUser(Role.ADMIN));
        Ticket ticket = createTicket(owner, "Printer jammed", "Cannot print invoices");
        assertEquals(Status.NEW, ticket.getStatus());
        assertTrue(ticket.isAwaitingAdminReply());

        ticketService.addMessage(admin, ticket.getId(), new CreateMessageRequest("Checking this now"));

        Ticket updated = tickets.findById(ticket.getId()).orElseThrow();
        assertEquals(Status.IN_PROGRESS, updated.getStatus());
        assertFalse(updated.isAwaitingAdminReply());
    }

    @Test
    void requesterReplyReopensResolvedTicketAndEscalatesUrgentFollowUps() {
        AuthUser owner = asAuthUser(newUser(Role.USER));
        AuthUser admin = asAuthUser(newUser(Role.ADMIN));
        Ticket ticket = createTicket(owner, "Question", "How do I change my avatar?");
        assertEquals(Priority.LOW, ticket.getPriority());

        ticketService.changeStatus(admin, ticket.getId(), Status.IN_PROGRESS);
        ticketService.changeStatus(admin, ticket.getId(), Status.RESOLVED);

        ticketService.addMessage(owner, ticket.getId(),
                new CreateMessageRequest("Actually this caused data loss across production!"));

        Ticket reopened = tickets.findById(ticket.getId()).orElseThrow();
        assertEquals(Status.IN_PROGRESS, reopened.getStatus());
        assertEquals(Priority.CRITICAL, reopened.getPriority());
        assertTrue(reopened.isAwaitingAdminReply());
    }

    @Test
    void closedTicketsLeaveActiveQueueAndCannotBeUnarchived() {
        AuthUser owner = asAuthUser(newUser(Role.USER));
        AuthUser admin = asAuthUser(newUser(Role.ADMIN));
        String tag = "ClosedCheck-" + UUID.randomUUID();
        Ticket ticket = createTicket(owner, tag, "Minor cosmetic issue");

        ticketService.changeStatus(admin, ticket.getId(), Status.CLOSED);

        assertTrue(ids(ticketService.list(admin, null, null, null, false, tag, null, 0, 10)).isEmpty());
        assertTrue(ids(ticketService.list(owner, null, null, null, false, tag, null, 0, 10)).isEmpty());
        assertEquals(List.of(ticket.getId()),
                ids(ticketService.list(admin, null, null, null, true, tag, null, 0, 10)));
        assertEquals(List.of(ticket.getId()),
                ids(ticketService.list(owner, null, null, null, true, tag, null, 0, 10)));

        assertThrows(ConflictException.class, () -> ticketService.archive(owner, ticket.getId(), false));
    }

    @Test
    void importantTicketsStayAboveNewerLowPriorityTickets() {
        AuthUser owner = asAuthUser(newUser(Role.USER));
        String tag = "PriorityOrder-" + UUID.randomUUID();
        Ticket urgent = createTicket(owner, tag + " production down", "Database outage with data loss");
        Ticket low = createTicket(owner, tag + " question", "Just a small suggestion");

        TicketPage active = ticketService.list(owner, null, null, null, false, tag, null, 0, 10);
        assertEquals(List.of(urgent.getId(), low.getId()), ids(active));
    }

    @Test
    void lifecycleServiceEscalatesUnreviewedNewTicketsAndAutoResolvesThenAutoClosesIdleTickets() {
        User adminUser = newUser(Role.ADMIN);
        AuthUser owner = asAuthUser(newUser(Role.USER));
        AuthUser admin = asAuthUser(adminUser);

        Ticket staleNew = createTicket(owner, "Forgotten ticket " + UUID.randomUUID(), "Cannot export PDF report");
        assertEquals(Priority.MEDIUM, staleNew.getPriority());
        staleNew.setLastActivityAt(Instant.now().minus(30, ChronoUnit.HOURS));
        tickets.save(staleNew);

        Ticket solvedIdle = createTicket(owner, "Solved ticket " + UUID.randomUUID(), "Cannot export CSV");
        ticketService.addMessage(admin, solvedIdle.getId(), new CreateMessageRequest("Fixed on your account!"));
        Ticket savedSolved = tickets.findById(solvedIdle.getId()).orElseThrow();
        savedSolved.setLastActivityAt(Instant.now().minus(80, ChronoUnit.HOURS));
        tickets.save(savedSolved);

        Clock nowClock = Clock.fixed(Instant.now(), ZoneOffset.UTC);
        TicketLifecycleService lifecycle = new TicketLifecycleService(
                tickets, messages, audit, notifications, nowClock, true, 24, 72, 120);

        lifecycle.processLifecycle();

        Ticket escalated = tickets.findById(staleNew.getId()).orElseThrow();
        assertEquals(Priority.HIGH, escalated.getPriority());
        assertNotNull(escalated.getEscalatedAt());
        assertTrue(notificationRepository.findTop50ByRecipientIdOrderByCreatedAtDescIdDesc(adminUser.getId()).stream()
                .anyMatch(n -> n.getTicketId().equals(staleNew.getId()) && n.getMessage().contains("waiting in New")));

        Ticket resolved = tickets.findById(solvedIdle.getId()).orElseThrow();
        assertEquals(Status.RESOLVED, resolved.getStatus());
        List<TicketMessage> threadAfterResolve = messages.findByTicketIdOrderByCreatedAtAscIdAsc(solvedIdle.getId());
        assertEquals(TicketService.AUTO_RESOLVED_TEXT, threadAfterResolve.get(threadAfterResolve.size() - 1).getBody());

        // Advance clock past auto-close threshold (120h after resolution)
        TicketLifecycleService laterLifecycle = new TicketLifecycleService(
                tickets, messages, audit, notifications,
                Clock.fixed(nowClock.instant().plus(121, ChronoUnit.HOURS), ZoneOffset.UTC),
                true, 24, 72, 120);
        laterLifecycle.processLifecycle();

        Ticket closed = tickets.findById(solvedIdle.getId()).orElseThrow();
        assertEquals(Status.CLOSED, closed.getStatus());
        assertTrue(closed.isArchivedByAdmin());
        assertTrue(closed.isArchivedByOwner());
    }

    private Ticket createTicket(AuthUser owner, String title, String description) {
        Long categoryId = categories.findByNameIgnoreCase("Technical").orElseThrow().getId();
        return ticketService.create(owner, new CreateTicketRequest(title, description, categoryId));
    }

    private User newUser(Role role) {
        return users.save(new User("Test " + role, UUID.randomUUID() + "@example.com", hasher.hash("Secret12345!"), role));
    }

    private static AuthUser asAuthUser(User user) {
        return new AuthUser(user.getId(), user.getRole());
    }

    private static List<Long> ids(TicketPage page) {
        return page.items().stream()
                .filter(ticket -> ticket != null)
                .map(ticket -> ticket.getId())
                .toList();
    }
}
