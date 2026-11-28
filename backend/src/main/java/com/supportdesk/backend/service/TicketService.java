package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Category;
import com.supportdesk.backend.domain.NotificationType;
import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.TicketMessage;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.CreateMessageRequest;
import com.supportdesk.backend.dto.CreateTicketRequest;
import com.supportdesk.backend.dto.TicketDetails;
import com.supportdesk.backend.exception.ConflictException;
import com.supportdesk.backend.exception.ForbiddenException;
import com.supportdesk.backend.exception.NotFoundException;
import com.supportdesk.backend.exception.UnauthorizedException;
import com.supportdesk.backend.pipeline.StatusWorkflow;
import com.supportdesk.backend.pipeline.TicketPipeline;
import com.supportdesk.backend.repository.TicketMessageRepository;
import com.supportdesk.backend.repository.TicketRepository;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Business rules and access control for tickets:
 * users create tickets and see only their own; admins see all tickets and change statuses.
 * Messages: the ticket's owner and any admin can read and write them (until the ticket is closed).
 */
@Service
public class TicketService {

    private static final Sort NEWEST_FIRST =
            Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id"));

    private final TicketRepository tickets;
    private final TicketMessageRepository messages;
    private final UserRepository users;
    private final TicketPipeline pipeline;
    private final StatusWorkflow workflow;
    private final AuditService audit;
    private final NotificationService notifications;

    public TicketService(TicketRepository tickets, TicketMessageRepository messages, UserRepository users,
                         TicketPipeline pipeline, StatusWorkflow workflow, AuditService audit,
                         NotificationService notifications) {
        this.tickets = tickets;
        this.messages = messages;
        this.users = users;
        this.pipeline = pipeline;
        this.workflow = workflow;
        this.audit = audit;
        this.notifications = notifications;
    }

    @Transactional
    public Ticket create(AuthUser caller, CreateTicketRequest request) {
        if (caller.isAdmin()) {
            throw new ForbiddenException("Admins process tickets, they do not create them");
        }
        User owner = findAccount(caller);

        Ticket ticket = new Ticket();
        ticket.setOwnerId(owner.getId());
        ticket.setRequesterName(owner.getName());
        ticket.setRequesterEmail(owner.getEmail());
        ticket.setTitle(request.title());
        ticket.setDescription(request.description());
        ticket.setCategory(request.category());
        ticket.setStatus(Status.NEW);
        ticket.setPriority(Priority.MEDIUM);

        pipeline.run(ticket); // normalize + classify priority

        Ticket saved = tickets.save(ticket);
        audit.record(saved.getId(), "CREATED",
                "Ticket created in category " + saved.getCategory()
                        + ", priority set to " + saved.getPriority() + " automatically");
        notifications.notifyAdmins(saved, NotificationType.TICKET_CREATED,
                "New ticket " + quoted(saved) + " from " + saved.getRequesterName());
        return saved;
    }

    @Transactional(readOnly = true)
    public List<Ticket> list(AuthUser caller, Status status, Priority priority, Category category) {
        List<Ticket> visible = caller.isAdmin()
                ? tickets.findAll(NEWEST_FIRST)
                : tickets.findByOwnerId(caller.id(), NEWEST_FIRST);
        return visible.stream()
                .filter(t -> status == null || t.getStatus() == status)
                .filter(t -> priority == null || t.getPriority() == priority)
                .filter(t -> category == null || t.getCategory() == category)
                .toList();
    }

    @Transactional(readOnly = true)
    public TicketDetails details(AuthUser caller, Long id) {
        Ticket ticket = findVisible(caller, id);
        List<Status> allowed = caller.isAdmin() ? workflow.allowedFrom(ticket.getStatus()) : List.of();
        return new TicketDetails(ticket, audit.historyOf(id), allowed);
    }

    @Transactional
    public Ticket changeStatus(AuthUser caller, Long id, Status next) {
        if (!caller.isAdmin()) {
            throw new ForbiddenException("Only admins can change a ticket's status");
        }
        Ticket ticket = findVisible(caller, id);
        Status previous = ticket.getStatus();
        workflow.validate(previous, next);

        ticket.setStatus(next);
        Ticket saved = tickets.save(ticket);
        audit.record(id, "STATUS_CHANGED", previous + " -> " + next + " by admin");
        notifications.notifyUser(saved.getOwnerId(), saved, NotificationType.STATUS_CHANGED,
                "Ticket " + quoted(saved) + " moved to " + next.name().replace('_', ' ').toLowerCase());
        return saved;
    }

    @Transactional(readOnly = true)
    public List<TicketMessage> messagesOf(AuthUser caller, Long ticketId) {
        findVisible(caller, ticketId);
        return messages.findByTicketIdOrderByCreatedAtAscIdAsc(ticketId);
    }

    @Transactional
    public TicketMessage addMessage(AuthUser caller, Long ticketId, CreateMessageRequest request) {
        Ticket ticket = findVisible(caller, ticketId);
        if (ticket.getStatus() == Status.CLOSED) {
            throw new ConflictException("This ticket is closed, so no new messages can be added");
        }
        User author = findAccount(caller);
        TicketMessage saved = messages.save(new TicketMessage(ticketId, author, request.body().trim()));

        // the person on the other side of the conversation hears about it
        if (caller.isAdmin()) {
            notifications.notifyUser(ticket.getOwnerId(), ticket, NotificationType.NEW_MESSAGE,
                    "Support replied on " + quoted(ticket));
        } else {
            notifications.notifyAdmins(ticket, NotificationType.NEW_MESSAGE,
                    author.getName() + " wrote on " + quoted(ticket));
        }
        return saved;
    }

    private static String quoted(Ticket ticket) {
        return "\"" + ticket.getTitle() + "\"";
    }

    private User findAccount(AuthUser caller) {
        return users.findById(caller.id())
                .orElseThrow(() -> new UnauthorizedException("This account no longer exists"));
    }

    /** A ticket the caller may see. For someone else's ticket the answer is "not found", not "forbidden". */
    private Ticket findVisible(AuthUser caller, Long id) {
        return tickets.findById(id)
                .filter(t -> caller.isAdmin() || t.getOwnerId().equals(caller.id()))
                .orElseThrow(() -> new NotFoundException("Ticket " + id + " not found"));
    }
}
