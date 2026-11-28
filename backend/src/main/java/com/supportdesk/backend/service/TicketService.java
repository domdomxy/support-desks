package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.NotificationType;
import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.TicketHistory;
import com.supportdesk.backend.domain.TicketMessage;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.CreateMessageRequest;
import com.supportdesk.backend.dto.CreateTicketRequest;
import com.supportdesk.backend.dto.TicketDetails;
import com.supportdesk.backend.dto.TicketPage;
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
import java.util.Locale;

/**
 * Business rules and access control for tickets:
 * users create tickets and see only their own; admins see all tickets and change statuses.
 * Messages: the ticket's owner and any admin can read and write them (until the ticket is closed).
 */
@Service
public class TicketService {

    private static final Sort NEWEST_FIRST =
            Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id"));

    private static final int MAX_PAGE_SIZE = 100;

    /** Posted in every new ticket's conversation, and when a ticket is closed. */
    static final String RECEIVED_TEXT = "Thanks for contacting support. We have received your ticket and a member of the team "
            + "will reply here as soon as possible. You can add more details at any time.";
    static final String CLOSED_TEXT = "Support has closed this ticket. If the problem comes back or you have a new question, "
            + "please create a new ticket.";

    private final TicketRepository tickets;
    private final TicketMessageRepository messages;
    private final UserRepository users;
    private final TicketPipeline pipeline;
    private final StatusWorkflow workflow;
    private final AuditService audit;
    private final NotificationService notifications;
    private final PresenceTracker presence;
    private final CategoryService categories;

    public TicketService(TicketRepository tickets, TicketMessageRepository messages, UserRepository users,
                         TicketPipeline pipeline, StatusWorkflow workflow, AuditService audit,
                         NotificationService notifications, PresenceTracker presence,
                         CategoryService categories) {
        this.tickets = tickets;
        this.messages = messages;
        this.users = users;
        this.pipeline = pipeline;
        this.workflow = workflow;
        this.audit = audit;
        this.notifications = notifications;
        this.presence = presence;
        this.categories = categories;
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
        ticket.setCategory(categories.get(request.categoryId()));
        ticket.setStatus(Status.NEW);
        ticket.setPriority(Priority.MEDIUM);

        pipeline.run(ticket); // normalize + classify priority

        Ticket saved = tickets.save(ticket);
        audit.record(saved.getId(), "CREATED",
                "Ticket created in category " + saved.getCategory().getName()
                        + ", priority set to " + saved.getPriority() + " automatically");
        messages.save(TicketMessage.automated(saved.getId(), RECEIVED_TEXT)); // no notification: the ticket itself notifies
        notifications.notifyAdmins(saved, NotificationType.TICKET_CREATED,
                "New ticket " + quoted(saved) + " from " + saved.getRequesterName());
        return saved;
    }

    /**
     * One page of the tickets the caller may see, newest first.
     * Admins see every ticket; users see their own tickets that they have not deleted.
     * Both have an active list and an archive (archived = true): an admin's archive and a user's archive are
     * separate, so archiving a ticket as an admin does not hide it from its owner, and the other way round.
     * {@code search} looks in the title, description, requester and category (case-insensitive).
     */
    @Transactional(readOnly = true)
    public TicketPage list(AuthUser caller, Status status, Priority priority, Long categoryId, boolean archived,
                           String search, int page, int size) {
        List<Ticket> visible = caller.isAdmin()
                ? tickets.findAll(NEWEST_FIRST).stream()
                        .filter(t -> t.isArchivedByAdmin() == archived)
                        .toList()
                : tickets.findByOwnerId(caller.id(), NEWEST_FIRST).stream()
                        .filter(t -> !t.isDeletedByOwner())
                        .filter(t -> t.isArchivedByOwner() == archived)
                        .toList();

        String needle = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        List<Ticket> matching = visible.stream()
                .filter(t -> status == null || t.getStatus() == status)
                .filter(t -> priority == null || t.getPriority() == priority)
                .filter(t -> categoryId == null
                        || (t.getCategory() != null && t.getCategory().getId().equals(categoryId)))
                .filter(t -> needle.isEmpty() || matches(t, needle))
                .toList();

        int pageSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        int totalPages = (int) Math.ceil(matching.size() / (double) pageSize);
        int current = totalPages == 0 ? 0 : Math.min(Math.max(page, 0), totalPages - 1);
        int from = current * pageSize;
        int to = Math.min(from + pageSize, matching.size());
        return new TicketPage(List.copyOf(matching.subList(from, to)), current, pageSize, matching.size(), totalPages);
    }

    private static boolean matches(Ticket ticket, String needle) {
        return contains(ticket.getTitle(), needle)
                || contains(ticket.getDescription(), needle)
                || contains(ticket.getRequesterName(), needle)
                || contains(ticket.getRequesterEmail(), needle)
                || (ticket.getCategory() != null && contains(ticket.getCategory().getName(), needle))
                || needle.equals("#" + ticket.getId()); // "#12" finds ticket 12
    }

    private static boolean contains(String text, String needle) {
        return text != null && text.toLowerCase(Locale.ROOT).contains(needle);
    }

    @Transactional(readOnly = true)
    public TicketDetails details(AuthUser caller, Long id) {
        Ticket ticket = findVisible(caller, id);
        List<Status> allowed = caller.isAdmin() ? workflow.allowedFrom(ticket.getStatus()) : List.of();
        // an admin's own archiving is housekeeping: only admins see it in the history
        List<TicketHistory> history = audit.historyOf(id).stream()
                .filter(h -> caller.isAdmin() || !h.getAction().startsWith("ADMIN_"))
                .toList();
        return new TicketDetails(ticket, history, allowed);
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
        if (next == Status.CLOSED) {
            messages.save(TicketMessage.automated(id, CLOSED_TEXT)); // the status change below already notifies
        }
        if (!saved.isDeletedByOwner()) {
            notifications.notifyUser(saved.getOwnerId(), saved, NotificationType.STATUS_CHANGED,
                    "Ticket " + quoted(saved) + " moved to " + next.name().replace('_', ' ').toLowerCase());
        }
        return saved;
    }

    /**
     * Moves a ticket to the caller's own archive (or back). A user archives their own ticket and an admin
     * archives any ticket; the two archives are independent and nothing else about the ticket changes.
     */
    @Transactional
    public Ticket archive(AuthUser caller, Long id, boolean archived) {
        Ticket ticket = findVisible(caller, id);
        boolean admin = caller.isAdmin();
        boolean current = admin ? ticket.isArchivedByAdmin() : ticket.isArchivedByOwner();
        if (current == archived) {
            return ticket;
        }
        if (admin) {
            ticket.setArchivedByAdmin(archived);
        } else {
            ticket.setArchivedByOwner(archived);
        }
        Ticket saved = tickets.save(ticket);
        if (admin) {
            audit.record(id, archived ? "ADMIN_ARCHIVED" : "ADMIN_UNARCHIVED",
                    archived ? "Moved to the admins' archive" : "Brought back from the admins' archive");
        } else {
            audit.record(id, archived ? "ARCHIVED" : "UNARCHIVED",
                    archived ? "Moved to the archive by the requester"
                             : "Brought back from the archive by the requester");
        }
        return saved;
    }

    /**
     * Owner only: removes the ticket from the owner's side. It is kept for the admins,
     * who see that the requester deleted it, and the owner is no longer notified about it.
     */
    @Transactional
    public void deleteForOwner(AuthUser caller, Long id) {
        Ticket ticket = findOwned(caller, id, "delete");
        ticket.setDeletedByOwner(true);
        tickets.save(ticket);
        audit.record(id, "DELETED_BY_OWNER", "Deleted from the requester's list by the requester");
    }

    /**
     * Asking for a conversation's messages means the caller has it open: remember that (so new messages
     * do not notify them) and clear the "new message" notifications they already had for it.
     */
    @Transactional
    public List<TicketMessage> messagesOf(AuthUser caller, Long ticketId) {
        findVisible(caller, ticketId);
        presence.viewing(caller.id(), ticketId);
        notifications.markConversationSeen(caller.id(), ticketId);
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
        presence.viewing(caller.id(), ticketId); // writing in a conversation means being in it

        // the person on the other side hears about it, unless they have the conversation open right now
        if (caller.isAdmin()) {
            if (!ticket.isDeletedByOwner()) {
                notifications.notifyUserUnlessViewing(ticket.getOwnerId(), ticket, NotificationType.NEW_MESSAGE,
                        "Support replied on " + quoted(ticket));
            }
        } else {
            notifications.notifyAdminsUnlessViewing(ticket, NotificationType.NEW_MESSAGE,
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

    /** A ticket that belongs to the caller. Admins cannot archive or delete on the owner's behalf. */
    private Ticket findOwned(AuthUser caller, Long id, String action) {
        if (caller.isAdmin()) {
            throw new ForbiddenException("Only the person who created a ticket can " + action + " it");
        }
        return findVisible(caller, id);
    }

    /** A ticket the caller may see. For someone else's ticket the answer is "not found", not "forbidden". */
    private Ticket findVisible(AuthUser caller, Long id) {
        return tickets.findById(id)
                .filter(t -> caller.isAdmin() || (t.getOwnerId().equals(caller.id()) && !t.isDeletedByOwner()))
                .orElseThrow(() -> new NotFoundException("Ticket " + id + " not found"));
    }
}
