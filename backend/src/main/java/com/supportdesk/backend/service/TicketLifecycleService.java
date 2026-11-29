package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.NotificationType;
import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.TicketMessage;
import com.supportdesk.backend.repository.TicketMessageRepository;
import com.supportdesk.backend.repository.TicketRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * Automated ticket hygiene so forgotten tickets never stay stuck:
 * 1. Unreviewed NEW tickets past the SLA escalate priority and alert admins.
 * 2. Idle IN_PROGRESS tickets waiting on the requester auto-resolve (and reopen if the requester replies).
 * 3. Idle RESOLVED tickets auto-close and move to the archive out of the active queue.
 * Tickets that their requester deleted are left alone: admins can only read them.
 */
@Service
public class TicketLifecycleService {

    private static final List<Status> OPEN_STATUSES = List.of(Status.NEW, Status.IN_PROGRESS, Status.RESOLVED);

    private final TicketRepository tickets;
    private final TicketMessageRepository messages;
    private final AuditService audit;
    private final NotificationService notifications;
    private final Clock clock;
    private final boolean enabled;
    private final long newEscalateHours;
    private final long autoResolveHours;
    private final long autoCloseHours;
    /** Set by Spring; a service built by hand (in a test) has none and simply pushes nothing. */
    private TicketEvents events;

    @Autowired
    public TicketLifecycleService(TicketRepository tickets,
                                  TicketMessageRepository messages,
                                  AuditService audit,
                                  NotificationService notifications,
                                  @Value("${app.lifecycle.enabled:true}") boolean enabled,
                                  @Value("${app.lifecycle.new-escalate-hours:24}") long newEscalateHours,
                                  @Value("${app.lifecycle.auto-resolve-hours:72}") long autoResolveHours,
                                  @Value("${app.lifecycle.auto-close-hours:120}") long autoCloseHours) {
        this(tickets, messages, audit, notifications, Clock.systemUTC(),
                enabled, newEscalateHours, autoResolveHours, autoCloseHours);
    }

    TicketLifecycleService(TicketRepository tickets,
                           TicketMessageRepository messages,
                           AuditService audit,
                           NotificationService notifications,
                           Clock clock,
                           boolean enabled,
                           long newEscalateHours,
                           long autoResolveHours,
                           long autoCloseHours) {
        this.tickets = tickets;
        this.messages = messages;
        this.audit = audit;
        this.notifications = notifications;
        this.clock = clock;
        this.enabled = enabled;
        this.newEscalateHours = newEscalateHours;
        this.autoResolveHours = autoResolveHours;
        this.autoCloseHours = autoCloseHours;
    }

    @Autowired(required = false)
    void setEvents(TicketEvents events) {
        this.events = events;
    }

    private void announce(Ticket ticket) {
        if (events != null) {
            events.changed(ticket);
        }
    }

    @Scheduled(fixedDelayString = "${app.lifecycle.check-interval-ms:60000}")
    @Transactional
    public void runScheduledCheck() {
        if (enabled) {
            processLifecycle();
        }
    }

    @Transactional
    public void processLifecycle() {
        Instant now = Instant.now(clock);
        Duration newThreshold = Duration.ofHours(newEscalateHours);
        Duration resolveThreshold = Duration.ofHours(autoResolveHours);
        Duration closeThreshold = Duration.ofHours(autoCloseHours);

        for (Ticket ticket : tickets.findByStatusIn(OPEN_STATUSES)) {
            Instant lastActivity = ticket.getLastActivityAt();
            if (lastActivity == null || ticket.isDeletedByOwner()) {
                continue; // a ticket its requester deleted is frozen: nothing escalates, resolves or closes it
            }
            switch (ticket.getStatus()) {
                case NEW -> handleStaleNew(ticket, now, lastActivity, newThreshold);
                case IN_PROGRESS -> handleIdleInProgress(ticket, now, lastActivity, resolveThreshold);
                case RESOLVED -> handleIdleResolved(ticket, now, lastActivity, closeThreshold);
                case CLOSED -> { }
            }
        }
    }

    private void handleStaleNew(Ticket ticket, Instant now, Instant lastActivity, Duration threshold) {
        if (ticket.getEscalatedAt() != null || lastActivity.isAfter(now.minus(threshold))) {
            return;
        }
        Priority previous = ticket.getPriority();
        Priority next = previous.escalate();
        ticket.setPriority(next);
        ticket.setEscalatedAt(now);
        tickets.save(ticket);

        String details = next != previous
                ? "Unreviewed for over " + newEscalateHours + "h: priority raised " + previous + " -> " + next
                : "Unreviewed for over " + newEscalateHours + "h: flagged for review";
        audit.record(ticket.getId(), "ESCALATED", details);
        notifications.notifyAdmins(ticket, NotificationType.STATUS_CHANGED,
                "Ticket \"" + ticket.getTitle() + "\" has been waiting in New for over " + newEscalateHours + "h");
        announce(ticket);
    }

    private void handleIdleInProgress(Ticket ticket, Instant now, Instant lastActivity, Duration threshold) {
        if (ticket.isAwaitingAdminReply() || lastActivity.isAfter(now.minus(threshold))) {
            return;
        }
        ticket.setStatus(Status.RESOLVED);
        ticket.setAwaitingAdminReply(false);
        ticket.touch(now);
        tickets.save(ticket);

        messages.save(TicketMessage.automated(ticket.getId(), TicketService.AUTO_RESOLVED_TEXT));
        audit.record(ticket.getId(), "AUTO_RESOLVED",
                "IN_PROGRESS -> RESOLVED automatically after " + autoResolveHours + "h without requester follow-up");
        if (!ticket.isDeletedByOwner()) {
            notifications.notifyUser(ticket.getOwnerId(), ticket, NotificationType.STATUS_CHANGED,
                    "Ticket \"" + ticket.getTitle() + "\" was marked as resolved due to inactivity");
        }
        announce(ticket);
    }

    private void handleIdleResolved(Ticket ticket, Instant now, Instant lastActivity, Duration threshold) {
        if (lastActivity.isAfter(now.minus(threshold))) {
            return;
        }
        ticket.setStatus(Status.CLOSED);
        ticket.setAwaitingAdminReply(false);
        ticket.setArchivedByAdmin(true);
        ticket.setArchivedByOwner(true);
        ticket.touch(now);
        tickets.save(ticket);

        messages.save(TicketMessage.automated(ticket.getId(), TicketService.CLOSED_TEXT));
        audit.record(ticket.getId(), "AUTO_CLOSED",
                "RESOLVED -> CLOSED automatically after " + autoCloseHours + "h without activity");
        if (!ticket.isDeletedByOwner()) {
            notifications.notifyUser(ticket.getOwnerId(), ticket, NotificationType.STATUS_CHANGED,
                    "Ticket \"" + ticket.getTitle() + "\" was closed automatically");
        }
        announce(ticket);
    }
}
