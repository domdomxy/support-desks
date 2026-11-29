package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Notification;
import com.supportdesk.backend.domain.NotificationType;
import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.NotificationsResponse;
import com.supportdesk.backend.exception.NotFoundException;
import com.supportdesk.backend.repository.NotificationRepository;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Creates notifications when something happens on a ticket, and lets each person read their own.
 * Nobody can see or change another person's notifications (those answer "not found").
 */
@Service
public class NotificationService {

    private final NotificationRepository notifications;
    private final UserRepository users;
    private final PresenceTracker presence;

    public NotificationService(NotificationRepository notifications, UserRepository users, PresenceTracker presence) {
        this.notifications = notifications;
        this.users = users;
        this.presence = presence;
    }

    @Transactional
    public void notifyUser(Long recipientId, Ticket ticket, NotificationType type, String message) {
        notifications.save(new Notification(recipientId, ticket.getId(), type, message));
    }

    @Transactional
    public void notifyAdmins(Ticket ticket, NotificationType type, String message) {
        for (User admin : users.findByRole(Role.ADMIN)) {
            notifyUser(admin.getId(), ticket, type, message);
        }
    }

    /** Like notifyUser, but stays quiet if the person has this ticket's conversation open right now. */
    @Transactional
    public void notifyUserUnlessViewing(Long recipientId, Ticket ticket, NotificationType type, String message) {
        if (!presence.isViewing(recipientId, ticket.getId())) {
            notifyUser(recipientId, ticket, type, message);
        }
    }

    /** Like notifyAdmins, but skips every admin who has this ticket's conversation open right now. */
    @Transactional
    public void notifyAdminsUnlessViewing(Ticket ticket, NotificationType type, String message) {
        for (User admin : users.findByRole(Role.ADMIN)) {
            notifyUserUnlessViewing(admin.getId(), ticket, type, message);
        }
    }

    /** Opening a conversation reads its messages, so their "new message" notifications are done. */
    @Transactional
    public void markConversationSeen(Long recipientId, Long ticketId) {
        List<Notification> unseen = notifications.findByRecipientIdAndTicketIdAndTypeAndSeenFalse(
                recipientId, ticketId, NotificationType.NEW_MESSAGE);
        if (unseen.isEmpty()) {
            return;
        }
        unseen.forEach(n -> n.setSeen(true));
        notifications.saveAll(unseen);
    }

    @Transactional(readOnly = true)
    public NotificationsResponse listFor(AuthUser caller) {
        List<Notification> latest = notifications.findTop50ByRecipientIdOrderByCreatedAtDescIdDesc(caller.id());
        return new NotificationsResponse(notifications.countByRecipientIdAndSeenFalse(caller.id()), latest);
    }

    @Transactional
    public Notification markSeen(AuthUser caller, Long id) {
        Notification notification = notifications.findByIdAndRecipientId(id, caller.id())
                .orElseThrow(() -> new NotFoundException("Notification " + id + " not found"));
        notification.setSeen(true);
        return notifications.save(notification);
    }

    /** Removes one of the caller's own notifications. Somebody else's (or a missing one) answers "not found". */
    @Transactional
    public void dismiss(AuthUser caller, Long id) {
        Notification notification = notifications.findByIdAndRecipientId(id, caller.id())
                .orElseThrow(() -> new NotFoundException("Notification " + id + " not found"));
        notifications.delete(notification);
    }

    /** Removes every notification of the caller, read or not. Other people's are not touched. */
    @Transactional
    public void clearAll(AuthUser caller) {
        notifications.deleteAllByRecipientId(caller.id());
    }

    @Transactional
    public void markAllSeen(AuthUser caller) {
        List<Notification> unseen = notifications.findByRecipientIdAndSeenFalse(caller.id());
        unseen.forEach(n -> n.setSeen(true));
        notifications.saveAll(unseen);
    }
}
