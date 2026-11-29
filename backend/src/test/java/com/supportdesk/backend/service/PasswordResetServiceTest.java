package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.PasswordResetToken;
import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.repository.PasswordResetTokenRepository;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.PasswordHasher;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.Instant;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class PasswordResetServiceTest {

    private static final String OLD_PASSWORD = "Secret12345!";
    private static final String NEW_PASSWORD = "Brand-new-67890!";

    @Autowired PasswordResetService resets;
    @Autowired PasswordResetTokenRepository tokens;
    @Autowired UserRepository users;
    @Autowired PasswordHasher hasher;

    @Test
    void aValidLinkSetsTheNewPasswordAndWorksOnlyOnce() {
        User amira = newUser(Role.USER);
        String token = resets.createToken(amira);

        resets.resetPassword(token, NEW_PASSWORD);

        User reloaded = users.findById(amira.getId()).orElseThrow();
        assertTrue(hasher.verify(NEW_PASSWORD, reloaded.getPasswordHash()));
        assertFalse(hasher.verify(OLD_PASSWORD, reloaded.getPasswordHash()));
        assertThrows(IllegalArgumentException.class, () -> resets.resetPassword(token, "Another-one-13579!"));
    }

    @Test
    void theTokenIsNotStoredInTheClear() {
        User amira = newUser(Role.USER);
        String token = resets.createToken(amira);

        assertTrue(tokens.findAll().stream().noneMatch(t -> t.getTokenHash().equals(token)));
    }

    @Test
    void askingAgainReplacesTheEarlierLink() {
        User amira = newUser(Role.USER);
        String first = resets.createToken(amira);
        String second = resets.createToken(amira);

        assertThrows(IllegalArgumentException.class, () -> resets.resetPassword(first, NEW_PASSWORD));
        resets.resetPassword(second, NEW_PASSWORD);

        assertTrue(hasher.verify(NEW_PASSWORD, users.findById(amira.getId()).orElseThrow().getPasswordHash()));
    }

    @Test
    void anExpiredOrUnknownLinkChangesNothing() {
        User amira = newUser(Role.USER);
        String token = resets.createToken(amira);
        PasswordResetToken stored = tokens.findAll().stream()
                .filter(t -> t.getUserId().equals(amira.getId()))
                .findFirst().orElseThrow();
        tokens.delete(stored);
        tokens.save(new PasswordResetToken(amira.getId(), stored.getTokenHash(), Instant.now().minusSeconds(60)));

        assertThrows(IllegalArgumentException.class, () -> resets.resetPassword(token, NEW_PASSWORD));
        assertThrows(IllegalArgumentException.class, () -> resets.resetPassword("not-a-real-token", NEW_PASSWORD));

        assertTrue(hasher.verify(OLD_PASSWORD, users.findById(amira.getId()).orElseThrow().getPasswordHash()));
    }

    @Test
    void askingForAnUnknownEmailDoesNotFail() {
        assertDoesNotThrow(() -> resets.requestReset(UUID.randomUUID() + "@example.com"));
    }

    @Test
    void adminAccountsGetNoLink() {
        User admin = newUser(Role.ADMIN);

        resets.requestReset(admin.getEmail());

        assertTrue(tokens.findAll().stream().noneMatch(t -> t.getUserId().equals(admin.getId())));
    }

    @Test
    void theEmailIsMatchedWithoutCareForCaseOrSpaces() {
        User amira = newUser(Role.USER);

        resets.requestReset("  " + amira.getEmail().toUpperCase() + " ");

        assertTrue(tokens.findAll().stream().anyMatch(t -> t.getUserId().equals(amira.getId())));
    }

    private User newUser(Role role) {
        String email = UUID.randomUUID() + "@example.com";
        return users.save(new User("Test " + role, email, hasher.hash(OLD_PASSWORD), role));
    }
}
