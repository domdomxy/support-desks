package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.ChangePasswordRequest;
import com.supportdesk.backend.dto.UpdateProfileRequest;
import com.supportdesk.backend.dto.UserResponse;
import com.supportdesk.backend.exception.ConflictException;
import com.supportdesk.backend.exception.ForbiddenException;
import com.supportdesk.backend.exception.UnauthorizedException;
import com.supportdesk.backend.repository.NotificationRepository;
import com.supportdesk.backend.repository.PasswordResetTokenRepository;
import com.supportdesk.backend.repository.TicketHistoryRepository;
import com.supportdesk.backend.repository.TicketMessageRepository;
import com.supportdesk.backend.repository.TicketRepository;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.security.PasswordHasher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

/**
 * Profile editing and account deletion. Tickets, messages, history and notifications refer to the user by plain ids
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
    private final PasswordResetTokenRepository resetTokens;
    private final TicketEvents events;

    public AccountService(UserRepository users, TicketRepository tickets, TicketMessageRepository messages,
                          TicketHistoryRepository history, NotificationRepository notifications,
                          PasswordHasher hasher, PasswordResetTokenRepository resetTokens, TicketEvents events) {
        this.users = users;
        this.tickets = tickets;
        this.messages = messages;
        this.history = history;
        this.notifications = notifications;
        this.hasher = hasher;
        this.resetTokens = resetTokens;
        this.events = events;
    }

    /**
     * Changes the caller's own name and e-mail. Admins cannot: their profile is read-only. Changing the
     * e-mail needs the current password (403 when wrong, not 401, so the app does not sign the user out).
     * Tickets and messages keep a copy of the name (and the tickets of the e-mail), so those copies are
     * updated in the same transaction; otherwise old conversations would show a name that no longer exists.
     */
    @Transactional
    public UserResponse updateProfile(AuthUser caller, UpdateProfileRequest request) {
        User user = users.findById(caller.id())
                .orElseThrow(() -> new UnauthorizedException("This account no longer exists"));

        if (user.getRole() == Role.ADMIN) {
            throw new ForbiddenException("Admin profiles cannot be edited");
        }

        String name = request.name().trim().replaceAll("\\s+", " ");
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        boolean nameChanged = !name.equals(user.getName());
        boolean emailChanged = !email.equals(user.getEmail());
        if (name.isEmpty()) {
            throw new IllegalArgumentException("Name cannot be blank");
        }
        if (!nameChanged && !emailChanged) {
            return UserResponse.from(user);
        }

        if (emailChanged) {
            String password = request.currentPassword();
            if (password == null || password.isEmpty()) {
                throw new IllegalArgumentException("Enter your current password to change your email");
            }
            if (!hasher.verify(password, user.getPasswordHash())) {
                throw new ForbiddenException("Incorrect password");
            }
            if (users.existsByEmail(email)) {
                throw new ConflictException("An account with this email already exists");
            }
        }

        user.setName(name);
        user.setEmail(email);
        users.saveAndFlush(user);
        tickets.updateRequester(user.getId(), name, email);
        if (nameChanged) {
            messages.updateAuthorName(user.getId(), name);
        }
        events.listChanged(); // the requester's name and e-mail are on every one of their tickets
        return UserResponse.from(user);
    }

    /**
     * Changes the caller's own password. The current one is needed (403 when wrong, not 401, so the app does not
     * sign the user out). Admins cannot: their password comes from the server configuration. Any reset link that
     * was still waiting in somebody's inbox stops working.
     */
    @Transactional
    public void changePassword(AuthUser caller, ChangePasswordRequest request) {
        User user = users.findById(caller.id())
                .orElseThrow(() -> new UnauthorizedException("This account no longer exists"));

        if (user.getRole() == Role.ADMIN) {
            throw new ForbiddenException("Admin passwords are set in the server configuration");
        }
        if (!hasher.verify(request.currentPassword(), user.getPasswordHash())) {
            throw new ForbiddenException("Incorrect password");
        }
        if (request.currentPassword().equals(request.newPassword())) {
            throw new IllegalArgumentException("Choose a password different from your current one");
        }

        user.setPasswordHash(hasher.hash(request.newPassword()));
        users.save(user);
        resetTokens.deleteAllByUserId(user.getId());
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
        events.listChanged();
    }
}
