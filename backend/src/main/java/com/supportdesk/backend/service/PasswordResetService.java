package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.PasswordResetToken;
import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.repository.PasswordResetTokenRepository;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.PasswordHasher;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.concurrent.CompletableFuture;

/**
 * "Forgot password" and "reset password". Asking for a link always looks the same from outside, whether the
 * e-mail belongs to an account or not, so nobody can use it to find out who has an account. The link carries a
 * random token that works once and expires; only its hash is stored.
 * Admin accounts are left out: their password comes from the server configuration, not from the database.
 */
@Service
public class PasswordResetService {

    private static final int TOKEN_BYTES = 32;
    private static final String INVALID_LINK = "This reset link is invalid or has expired";

    private final UserRepository users;
    private final PasswordResetTokenRepository tokens;
    private final PasswordHasher hasher;
    private final PasswordResetMailer mailer;
    private final Duration validFor;
    private final String frontendUrl;
    private final SecureRandom random = new SecureRandom();

    public PasswordResetService(UserRepository users, PasswordResetTokenRepository tokens, PasswordHasher hasher,
                                PasswordResetMailer mailer,
                                @Value("${app.password-reset.expiry-minutes:30}") long expiryMinutes,
                                @Value("${app.frontend-url:http://localhost:4200}") String frontendUrl) {
        this.users = users;
        this.tokens = tokens;
        this.hasher = hasher;
        this.mailer = mailer;
        this.validFor = Duration.ofMinutes(expiryMinutes);
        this.frontendUrl = frontendUrl.endsWith("/") ? frontendUrl.substring(0, frontendUrl.length() - 1) : frontendUrl;
    }

    /**
     * Sends a reset link if the e-mail belongs to a normal user, and does nothing otherwise. The e-mail goes out on
     * another thread, so an existing account does not answer more slowly than an unknown one.
     */
    @Transactional
    public void requestReset(String email) {
        tokens.deleteExpired(Instant.now());
        User user = users.findByEmail(normalizeEmail(email)).orElse(null);
        if (user == null || user.getRole() != Role.USER) {
            return;
        }
        String token = createToken(user);
        String link = frontendUrl + "/reset-password?token=" + token;
        String to = user.getEmail();
        String name = user.getName();
        long minutes = validFor.toMinutes();
        CompletableFuture.runAsync(() -> mailer.sendResetLink(to, name, link, minutes));
    }

    /** Replaces any earlier link of this person with a new one and returns the token to put in the link. */
    @Transactional
    public String createToken(User user) {
        tokens.deleteAllByUserId(user.getId());
        byte[] bytes = new byte[TOKEN_BYTES];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tokens.save(new PasswordResetToken(user.getId(), sha256(token), Instant.now().plus(validFor)));
        return token;
    }

    /**
     * Sets the new password if the token is real, not expired and not used. Every link of that person is then
     * gone, so the same link cannot be used twice. A wrong, expired or used token all answer the same way.
     */
    @Transactional
    public void resetPassword(String token, String newPassword) {
        PasswordResetToken found = tokens.findByTokenHash(sha256(token.trim())).orElse(null);
        if (found == null || found.isExpired(Instant.now())) {
            throw new IllegalArgumentException(INVALID_LINK);
        }
        User user = users.findById(found.getUserId())
                .filter(u -> u.getRole() == Role.USER)
                .orElseThrow(() -> new IllegalArgumentException(INVALID_LINK));
        user.setPasswordHash(hasher.hash(newPassword));
        users.save(user);
        tokens.deleteAllByUserId(user.getId());
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private static String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is not available", e);
        }
    }
}
