package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.NotificationType;
import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.TicketAttachment;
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
import com.supportdesk.backend.exception.UnsupportedAttachmentTypeException;
import com.supportdesk.backend.pipeline.PriorityClassifier;
import com.supportdesk.backend.pipeline.StatusWorkflow;
import com.supportdesk.backend.pipeline.TicketPipeline;
import com.supportdesk.backend.repository.TicketAttachmentRepository;
import com.supportdesk.backend.repository.TicketMessageRepository;
import com.supportdesk.backend.repository.TicketRepository;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Paths;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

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
    private static final int MAX_ATTACHMENTS_PER_MESSAGE = 5;
    private static final long MAX_ATTACHMENT_BYTES = 5L * 1024 * 1024;

    /** Posted in every new ticket's conversation, and when a ticket is closed. */
    static final String RECEIVED_TEXT = "Thanks for contacting support. We have received your ticket and a member of the team "
            + "will reply here as soon as possible. You can add more details at any time.";
    static final String CLOSED_TEXT = "Support has closed this ticket. If the problem comes back or you have a new question, "
            + "please create a new ticket.";
    static final String AUTO_RESOLVED_TEXT = "No new activity after support's last update, so this ticket was marked as resolved. "
            + "Reply here at any time to reopen it.";

    /** How close to the ticket's own creation the message with its files is written (it is the same request). */
    private static final Duration CREATION_WINDOW = Duration.ofSeconds(10);

    private final TicketRepository tickets;
    private final TicketMessageRepository messages;
    private final TicketAttachmentRepository attachments;
    private final UserRepository users;
    private final TicketPipeline pipeline;
    private final PriorityClassifier priorityClassifier;
    private final StatusWorkflow workflow;
    private final AuditService audit;
    private final NotificationService notifications;
    private final PresenceTracker presence;
    private final CategoryService categories;
    private final TicketEvents events;

    public TicketService(TicketRepository tickets, TicketMessageRepository messages,
                         TicketAttachmentRepository attachments, UserRepository users,
                         TicketPipeline pipeline, PriorityClassifier priorityClassifier, StatusWorkflow workflow,
                         AuditService audit, NotificationService notifications, PresenceTracker presence,
                         CategoryService categories, TicketEvents events) {
        this.tickets = tickets;
        this.messages = messages;
        this.attachments = attachments;
        this.users = users;
        this.pipeline = pipeline;
        this.priorityClassifier = priorityClassifier;
        this.workflow = workflow;
        this.audit = audit;
        this.notifications = notifications;
        this.presence = presence;
        this.categories = categories;
        this.events = events;
    }

    @Transactional
    public Ticket create(AuthUser caller, CreateTicketRequest request) {
        return createInternal(caller, request, List.of());
    }

    @Transactional
    public Ticket createWithAttachments(AuthUser caller, String rawTitle, String rawDescription,
                                        Long categoryId, List<MultipartFile> files) {
        String title = rawTitle == null ? "" : rawTitle.trim();
        String description = rawDescription == null ? "" : rawDescription.trim();
        if (title.length() < 5 || title.length() > 120) {
            throw new IllegalArgumentException("Title must be between 5 and 120 characters");
        }
        if (description.length() < 10 || description.length() > 2000) {
            throw new IllegalArgumentException("Description must be between 10 and 2000 characters");
        }
        if (categoryId == null) {
            throw new IllegalArgumentException("Category is required");
        }
        List<MultipartFile> fileList = files == null ? List.of() : files;
        validateFiles(fileList);
        return createInternal(caller, new CreateTicketRequest(title, description, categoryId), fileList);
    }

    private Ticket createInternal(AuthUser caller, CreateTicketRequest request, List<MultipartFile> files) {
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
        if (!files.isEmpty()) {
            TicketMessage initialAttachmentsMsg = new TicketMessage(saved.getId(), owner, "");
            initialAttachmentsMsg.setSentWithTicket(true); // these files belong to the ticket itself, not to the conversation
            initialAttachmentsMsg = messages.save(initialAttachmentsMsg);
            saveAttachments(saved.getId(), initialAttachmentsMsg.getId(), files);
        }
        notifications.notifyAdmins(saved, NotificationType.TICKET_CREATED,
                "New ticket " + quoted(saved) + " from " + saved.getRequesterName());
        events.changed(saved);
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
        return list(caller, status, priority, categoryId, archived, search, null, page, size);
    }

    @Transactional(readOnly = true)
    public TicketPage list(AuthUser caller, Status status, Priority priority, Long categoryId, boolean archived,
                           String search, String sort, int page, int size) {
        List<Ticket> visible = caller.isAdmin()
                ? tickets.findAll(NEWEST_FIRST).stream()
                        .filter(t -> archived == inAdminArchive(t))
                        .toList()
                : tickets.findByOwnerId(caller.id(), NEWEST_FIRST).stream()
                        .filter(t -> !t.isDeletedByOwner())
                        .filter(t -> archived
                                ? (t.isArchivedByOwner() || t.getStatus() == Status.CLOSED)
                                : (!t.isArchivedByOwner() && t.getStatus() != Status.CLOSED))
                        .toList();

        String needle = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        List<Ticket> matching = visible.stream()
                .filter(t -> status == null || t.getStatus() == status)
                .filter(t -> priority == null || t.getPriority() == priority)
                .filter(t -> categoryId == null
                        || (t.getCategory() != null && t.getCategory().getId().equals(categoryId)))
                .filter(t -> needle.isEmpty() || matches(t, needle))
                .sorted(comparatorFor(sort, archived))
                .toList();

        int pageSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        int totalPages = (int) Math.ceil(matching.size() / (double) pageSize);
        int current = totalPages == 0 ? 0 : Math.min(Math.max(page, 0), totalPages - 1);
        int from = current * pageSize;
        int to = Math.min(from + pageSize, matching.size());
        return new TicketPage(List.copyOf(matching.subList(from, to)), current, pageSize, matching.size(), totalPages);
    }

    private static Comparator<Ticket> comparatorFor(String sort, boolean archived) {
        Comparator<Ticket> newest = Comparator.comparing((Ticket ticket) -> ticket.getCreatedAt())
                .thenComparing(ticket -> ticket.getId())
                .reversed();
        if ("oldest".equalsIgnoreCase(sort)) {
            return Comparator.comparing((Ticket ticket) -> ticket.getCreatedAt()).thenComparing(ticket -> ticket.getId());
        }
        if ("newest".equalsIgnoreCase(sort)) {
            return newest;
        }
        if ("updated".equalsIgnoreCase(sort) || (archived && (sort == null || sort.isBlank()))) {
            return Comparator.comparing((Ticket ticket) -> ticket.getLastActivityAt())
                    .thenComparing((Ticket ticket) -> ticket.getId())
                    .reversed();
        }
        return Comparator.comparingInt((Ticket ticket) -> ticket.getPriority().ordinal()).reversed()
                .thenComparing(Comparator.comparing((Ticket ticket) -> ticket.isAwaitingAdminReply()).reversed())
                .thenComparing(newest);
    }

    /**
     * What puts a ticket in the admins' archive: an admin archived it, it is closed, or its requester deleted it.
     * The last one is a rule, not only a flag, so tickets deleted before the flag was set on deletion count too.
     */
    private static boolean inAdminArchive(Ticket ticket) {
        return ticket.isArchivedByAdmin() || ticket.isDeletedByOwner() || ticket.getStatus() == Status.CLOSED;
    }

    private static boolean matches(Ticket ticket, String needle) {
        return contains(ticket.getTitle(), needle)
                || contains(ticket.getDescription(), needle)
                || contains(ticket.getRequesterName(), needle)
                || contains(ticket.getRequesterEmail(), needle)
                || (ticket.getCategory() != null && contains(ticket.getCategory().getName(), needle))
                || needle.equals("#" + ticket.getId())             // "#12" finds ticket 12
                || needle.equals(String.valueOf(ticket.getId())); // so does "12"
    }

    private static boolean contains(String text, String needle) {
        return text != null && text.toLowerCase(Locale.ROOT).contains(needle);
    }

    @Transactional(readOnly = true)
    public TicketDetails details(AuthUser caller, Long id) {
        Ticket ticket = findVisible(caller, id);
        List<Status> allowed = caller.isAdmin() && !ticket.isDeletedByOwner()
                ? workflow.allowedFrom(ticket.getStatus())
                : List.of();
        // an admin's own archiving is housekeeping: only admins see it in the history
        List<TicketHistory> history = audit.historyOf(id).stream()
                .filter(h -> caller.isAdmin() || !h.getAction().startsWith("ADMIN_"))
                .toList();
        return new TicketDetails(ticket, history, allowed, ticketAttachments(ticket));
    }

    /**
     * The files that came with the ticket itself: the ones attached when it was created. They are saved in a
     * message of the requester with no text, marked as sent with the ticket. Rows from before that mark existed
     * are recognised by their timing instead: the first message of the requester, with no text, written within
     * seconds of the ticket. A file sent later in the conversation is never one of them.
     */
    private List<TicketAttachment> ticketAttachments(Ticket ticket) {
        List<TicketMessage> thread = messages.findByTicketIdOrderByCreatedAtAscIdAsc(ticket.getId());
        TicketMessage creationMessage = thread.stream()
                .filter(m -> Boolean.TRUE.equals(m.getSentWithTicket()))
                .findFirst()
                .or(() -> legacyCreationMessage(ticket, thread))
                .orElse(null);
        if (creationMessage == null) {
            return List.of();
        }
        return attachments.findByTicketIdOrderByIdAsc(ticket.getId()).stream()
                .filter(a -> Objects.equals(a.getMessageId(), creationMessage.getId()))
                .toList();
    }

    private static java.util.Optional<TicketMessage> legacyCreationMessage(Ticket ticket, List<TicketMessage> thread) {
        return thread.stream()
                .filter(m -> !m.isAutomated() && Objects.equals(m.getAuthorId(), ticket.getOwnerId()))
                .findFirst()
                .filter(m -> m.getSentWithTicket() == null) // an explicit "no" means it was written later
                .filter(m -> m.getBody() == null || m.getBody().isBlank())
                .filter(m -> ticket.getCreatedAt() != null && m.getCreatedAt() != null
                        && Duration.between(ticket.getCreatedAt(), m.getCreatedAt()).abs().compareTo(CREATION_WINDOW) <= 0);
    }

    @Transactional
    public Ticket changeStatus(AuthUser caller, Long id, Status next) {
        if (!caller.isAdmin()) {
            throw new ForbiddenException("Only admins can change a ticket's status");
        }
        Ticket ticket = findVisible(caller, id);
        requireNotDeleted(ticket);
        Status previous = ticket.getStatus();
        workflow.validate(previous, next);

        ticket.setStatus(next);
        ticket.touch(Instant.now());
        if (next != Status.NEW) {
            ticket.setEscalatedAt(null);
        }
        ticket.setAwaitingAdminReply(next == Status.NEW);
        if (next == Status.CLOSED) {
            ticket.setArchivedByAdmin(true);
            ticket.setArchivedByOwner(true);
        }
        Ticket saved = tickets.save(ticket);
        audit.record(id, "STATUS_CHANGED", previous + " -> " + next + " by admin");
        if (next == Status.CLOSED) {
            messages.save(TicketMessage.automated(id, CLOSED_TEXT)); // the status change below already notifies
        }
        if (!saved.isDeletedByOwner()) {
            notifications.notifyUser(saved.getOwnerId(), saved, NotificationType.STATUS_CHANGED,
                    "Ticket " + quoted(saved) + " moved to " + next.name().replace('_', ' ').toLowerCase());
        }
        events.changed(saved);
        return saved;
    }

    @Transactional
    public Ticket changePriority(AuthUser caller, Long id, Priority next) {
        if (!caller.isAdmin()) {
            throw new ForbiddenException("Only admins can change a ticket's priority");
        }
        Ticket ticket = findVisible(caller, id);
        requireNotDeleted(ticket);
        if (ticket.getStatus() == Status.CLOSED) {
            throw new ConflictException("Closed tickets cannot change priority");
        }
        Priority previous = ticket.getPriority();
        if (previous == next) {
            return ticket;
        }
        ticket.setPriority(next);
        ticket.touch(Instant.now());
        Ticket saved = tickets.save(ticket);
        audit.record(id, "PRIORITY_CHANGED", previous + " -> " + next + " by admin");
        events.changed(saved);
        return saved;
    }

    /**
     * Moves a ticket to the caller's own archive (or back). A user archives their own ticket and an admin
     * archives any ticket; the two archives are independent and nothing else about the ticket changes.
     */
    @Transactional
    public Ticket archive(AuthUser caller, Long id, boolean archived) {
        Ticket ticket = findVisible(caller, id);
        requireNotDeleted(ticket); // only an admin can get this far with a deleted ticket
        if (!archived && ticket.getStatus() == Status.CLOSED) {
            throw new ConflictException("Closed tickets stay in the archive");
        }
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
        events.changed(saved);
        return saved;
    }

    /**
     * Owner only: removes the ticket from the owner's side, and the owner is no longer notified about it.
     * The admins keep it, but only to read: it moves to their archive by itself, and nothing about it can be
     * changed any more (status, priority, archiving, messages).
     */
    @Transactional
    public void deleteForOwner(AuthUser caller, Long id) {
        Ticket ticket = findOwned(caller, id, "delete");
        ticket.setDeletedByOwner(true);
        ticket.setArchivedByAdmin(true);
        tickets.save(ticket);
        audit.record(id, "DELETED_BY_OWNER",
                "Deleted by the requester. Moved to the admins' archive, where it is read-only");
        events.changed(ticket);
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
        List<TicketMessage> list = messages.findByTicketIdOrderByCreatedAtAscIdAsc(ticketId);
        Map<Long, List<TicketAttachment>> byMessage = new HashMap<>();
        for (TicketAttachment attachment : attachments.findByTicketIdOrderByIdAsc(ticketId)) {
            if (attachment != null && attachment.getMessageId() != null) {
                byMessage.computeIfAbsent(attachment.getMessageId(), ignored -> new ArrayList<>())
                        .add(attachment);
            }
        }
        for (TicketMessage message : list) {
            message.setAttachments(byMessage.getOrDefault(message.getId(), List.of()));
        }
        return list;
    }

    @Transactional
    public TicketMessage addMessage(AuthUser caller, Long ticketId, CreateMessageRequest request) {
        return saveMessage(caller, ticketId, request.body().trim(), List.of());
    }

    @Transactional
    public TicketMessage addMessageWithAttachments(AuthUser caller, Long ticketId, String rawBody,
                                                   List<MultipartFile> files) {
        String body = rawBody == null ? "" : rawBody.trim();
        if (body.length() > 2000) {
            throw new IllegalArgumentException("Message body cannot exceed 2000 characters");
        }
        List<MultipartFile> fileList = files == null ? List.of() : files;
        if (body.isEmpty() && fileList.isEmpty()) {
            throw new IllegalArgumentException("Please enter a message or attach at least one file");
        }
        validateFiles(fileList);
        return saveMessage(caller, ticketId, body, fileList);
    }

    @Transactional(readOnly = true)
    public TicketAttachment getAttachment(AuthUser caller, Long ticketId, Long attachmentId) {
        findVisible(caller, ticketId);
        return attachments.findByIdAndTicketId(attachmentId, ticketId)
                .orElseThrow(() -> new NotFoundException("Attachment " + attachmentId + " not found"));
    }

    private TicketMessage saveMessage(AuthUser caller, Long ticketId, String body, List<MultipartFile> files) {
        Ticket ticket = findVisible(caller, ticketId);
        requireNotDeleted(ticket);
        if (ticket.getStatus() == Status.CLOSED) {
            throw new ConflictException("This ticket is closed, so no new messages can be added");
        }
        User author = findAccount(caller);
        TicketMessage newMessage = new TicketMessage(ticketId, author, body);
        newMessage.setSentWithTicket(false);
        TicketMessage saved = messages.save(newMessage);
        List<TicketAttachment> savedAttachments = saveAttachments(ticketId, saved.getId(), files);
        saved.setAttachments(savedAttachments);

        presence.viewing(caller.id(), ticketId); // writing in a conversation means being in it
        applyMessageSideEffects(caller, ticket, author, body);
        events.changed(ticket);
        return saved;
    }

    private void validateFiles(List<MultipartFile> files) {
        if (files.size() > MAX_ATTACHMENTS_PER_MESSAGE) {
            throw new IllegalArgumentException("You can attach up to " + MAX_ATTACHMENTS_PER_MESSAGE + " files");
        }
        for (MultipartFile file : files) {
            if (file == null || file.isEmpty()) {
                throw new IllegalArgumentException("Empty files cannot be attached");
            }
            if (file.getSize() > MAX_ATTACHMENT_BYTES) {
                throw new IllegalArgumentException("Each attachment must be 5 MB or smaller");
            }
            requireMediaType(file); // only images and videos, checked on the real content
        }
    }

    private List<TicketAttachment> saveAttachments(Long ticketId, Long messageId, List<MultipartFile> files) {
        List<TicketAttachment> savedAttachments = new ArrayList<>();
        for (MultipartFile file : files) {
            String filename = sanitizeFilename(file.getOriginalFilename());
            String contentType = requireMediaType(file); // the detected type, not the one the browser claimed
            try {
                TicketAttachment entity = new TicketAttachment(
                        ticketId, messageId, filename, contentType, file.getBytes());
                savedAttachments.add(attachments.save(entity));
            } catch (IOException ex) {
                throw new IllegalArgumentException("Could not read uploaded file: " + filename);
            }
        }
        return savedAttachments;
    }

    private void applyMessageSideEffects(AuthUser caller, Ticket ticket, User author, String body) {
        Long ticketId = ticket.getId();
        ticket.touch(Instant.now());
        if (caller.isAdmin()) {
            ticket.setAwaitingAdminReply(false);
            if (ticket.getStatus() == Status.NEW) {
                ticket.setStatus(Status.IN_PROGRESS);
                ticket.setEscalatedAt(null);
                audit.record(ticketId, "STATUS_CHANGED", "NEW -> IN_PROGRESS automatically when support replied");
                if (!ticket.isDeletedByOwner()) {
                    notifications.notifyUserUnlessViewing(ticket.getOwnerId(), ticket, NotificationType.STATUS_CHANGED,
                            "Ticket " + quoted(ticket) + " moved to in progress");
                }
            }
        } else {
            ticket.setAwaitingAdminReply(true);
            if (ticket.getStatus() == Status.RESOLVED) {
                ticket.setStatus(Status.IN_PROGRESS);
                audit.record(ticketId, "STATUS_CHANGED", "RESOLVED -> IN_PROGRESS automatically when the requester replied");
                notifications.notifyAdminsUnlessViewing(ticket, NotificationType.STATUS_CHANGED,
                        "Ticket " + quoted(ticket) + " reopened by " + author.getName());
            }
            if (!body.isEmpty()) {
                Priority detected = priorityClassifier.classify(body);
                if (detected.ordinal() > ticket.getPriority().ordinal()) {
                    Priority previousPriority = ticket.getPriority();
                    ticket.setPriority(detected);
                    audit.record(ticketId, "PRIORITY_ESCALATED",
                            previousPriority + " -> " + detected + " automatically from requester follow-up");
                    notifications.notifyAdmins(ticket, NotificationType.STATUS_CHANGED,
                            "Ticket " + quoted(ticket) + " escalated to " + detected.name().toLowerCase() + " priority");
                }
            }
        }
        tickets.save(ticket);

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
    }

    private static String sanitizeFilename(String raw) {
        if (raw == null || raw.isBlank()) return "attachment";
        String base = Paths.get(raw.replace('\\', '/')).getFileName().toString()
                .replaceAll("[\\r\\n\\t]", "_").trim();
        if (base.isEmpty()) return "attachment";
        return base.length() > 255 ? base.substring(0, 255) : base;
    }

    /**
     * Tickets accept images and videos only. The type is read from the file's content (so a program renamed
     * to "photo.png" is refused) and the file name must not carry any other extension.
     * Returns the detected media type, which is what gets stored and served back.
     */
    private static String requireMediaType(MultipartFile file) {
        String filename = sanitizeFilename(file.getOriginalFilename());
        byte[] content;
        try {
            content = file.getBytes();
        } catch (IOException ex) {
            throw new IllegalArgumentException("Could not read uploaded file: " + filename);
        }
        String detected = AttachmentTypeDetector.detect(content);
        if (detected == null || !AttachmentTypeDetector.hasAllowedExtension(filename)) {
            throw new UnsupportedAttachmentTypeException(filename);
        }
        return detected;
    }

    /** A ticket its requester deleted stays readable for the admins, but nobody can act on it any more. */
    private static void requireNotDeleted(Ticket ticket) {
        if (ticket.isDeletedByOwner()) {
            throw new ConflictException("The requester deleted this ticket, so it is read-only");
        }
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
