package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.exception.ForbiddenException;
import com.supportdesk.backend.exception.UnauthorizedException;
import com.supportdesk.backend.repository.NotificationRepository;
import com.supportdesk.backend.repository.TicketHistoryRepository;
import com.supportdesk.backend.repository.TicketMessageRepository;
import com.supportdesk.backend.repository.TicketRepository;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.security.PasswordHasher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Account deletion. Tickets, messages, history and notifications refer to the user by plain ids
 * (there are no foreign keys), so nothing is removed automatically: everything that belongs to the
 * account is deleted here, in one transaction. Either all of it goes or none of it does.
 */
@Service
public class AccountService {

    private final UserRepository users;
    private final TicketRepository tickets;
    private final TicketMessageRepository messages;
    private final TicketHistoryRepository history;
    private final NotificationRepository notifications;
    private final PasswordHasher hasher;

    public AccountService(UserRepository users, TicketRepository tickets, TicketMessageRepository messages,
                          TicketHistoryRepository history, NotificationRepository notifications,
                          PasswordHasher hasher) {
        this.users = users;
        this.tickets = tickets;
        this.messages = messages;
        this.history = history;
        this.notifications = notifications;
        this.hasher = hasher;
    }

    /**
     * Deletes the caller's own account and everything attached to it. The caller always comes from the
     * token, so nobody can delete someone else's account. A wrong password is answered with 403, not 401:
     * a 401 would make the Angular app think the session expired and sign the user out.
     */
    @Transactional
    public void deleteAccount(AuthUser caller, String password) {
        User user = users.findById(caller.id())
                .orElseThrow(() -> new UnauthorizedException("This account no longer exists"));

        if (user.getRole() == Role.ADMIN) {
            throw new ForbiddenException("Admin accounts cannot be deleted");
        }
        if (!hasher.verify(password, user.getPasswordHash())) {
            throw new ForbiddenException("Incorrect password");
        }

        // includes tickets the user already "deleted" from their own list: the account is going away entirely
        List<Long> ticketIds = tickets.findIdsByOwnerId(user.getId());
        if (!ticketIds.isEmpty()) {
            messages.deleteAllByTicketIds(ticketIds);
            history.deleteAllByTicketIds(ticketIds);
            notifications.deleteAllByTicketIds(ticketIds); // admins were notified about these tickets too
            tickets.deleteAllByOwnerId(user.getId());
        }
        notifications.deleteAllByRecipientId(user.getId());
        users.deleteById(user.getId());
    }
}
