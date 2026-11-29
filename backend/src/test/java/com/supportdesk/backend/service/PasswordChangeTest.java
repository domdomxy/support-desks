package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.ChangePasswordRequest;
import com.supportdesk.backend.exception.ForbiddenException;
import com.supportdesk.backend.repository.PasswordResetTokenRepository;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.security.PasswordHasher;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class PasswordChangeTest {

    private static final String OLD_PASSWORD = "Secret12345!";
    private static final String NEW_PASSWORD = "Brand-new-67890!";

    @Autowired AccountService accounts;
    @Autowired PasswordResetService resets;
    @Autowired PasswordResetTokenRepository tokens;
    @Autowired UserRepository users;
    @Autowired PasswordHasher hasher;

    @Test
    void theNewPasswordReplacesTheOldOne() {
        User amira = newUser(Role.USER);

        accounts.changePassword(new AuthUser(amira.getId(), Role.USER),
                new ChangePasswordRequest(OLD_PASSWORD, NEW_PASSWORD));

        String stored = users.findById(amira.getId()).orElseThrow().getPasswordHash();
        assertTrue(hasher.verify(NEW_PASSWORD, stored));
        assertFalse(hasher.verify(OLD_PASSWORD, stored));
    }

    @Test
    void aWrongCurrentPasswordChangesNothing() {
        User amira = newUser(Role.USER);

        assertThrows(ForbiddenException.class, () -> accounts.changePassword(new AuthUser(amira.getId(), Role.USER),
                new ChangePasswordRequest("not-the-password", NEW_PASSWORD)));

        assertTrue(hasher.verify(OLD_PASSWORD, users.findById(amira.getId()).orElseThrow().getPasswordHash()));
    }

    @Test
    void theSamePasswordIsRefused() {
        User amira = newUser(Role.USER);

        assertThrows(IllegalArgumentException.class, () -> accounts.changePassword(new AuthUser(amira.getId(), Role.USER),
                new ChangePasswordRequest(OLD_PASSWORD, OLD_PASSWORD)));
    }

    @Test
    void adminPasswordsCannotBeChangedThisWay() {
        User admin = newUser(Role.ADMIN);

        assertThrows(ForbiddenException.class, () -> accounts.changePassword(new AuthUser(admin.getId(), Role.ADMIN),
                new ChangePasswordRequest(OLD_PASSWORD, NEW_PASSWORD)));

        assertTrue(hasher.verify(OLD_PASSWORD, users.findById(admin.getId()).orElseThrow().getPasswordHash()));
    }

    @Test
    void aResetLinkStillInSomeonesInboxStopsWorking() {
        User amira = newUser(Role.USER);
        String token = resets.createToken(amira);

        accounts.changePassword(new AuthUser(amira.getId(), Role.USER),
                new ChangePasswordRequest(OLD_PASSWORD, NEW_PASSWORD));

        assertThrows(IllegalArgumentException.class, () -> resets.resetPassword(token, "Another-one-13579!"));
        assertTrue(tokens.findAll().stream().noneMatch(t -> t.getUserId().equals(amira.getId())));
    }

    private User newUser(Role role) {
        String email = UUID.randomUUID() + "@example.com";
        return users.save(new User("Test " + role, email, hasher.hash(OLD_PASSWORD), role));
    }
}
