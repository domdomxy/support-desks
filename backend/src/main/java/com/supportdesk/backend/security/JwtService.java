package com.supportdesk.backend.security;

import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Issues and checks JSON Web Tokens signed with HMAC-SHA256 (HS256).
 * Token = base64url(header) . base64url(payload) . base64url(signature).
 * The payload is only read after the signature has been verified.
 * A production system would normally use a library (Spring Security, jjwt).
 */
@Component
public class JwtService {

    private static final String HEADER_JSON = "{\"alg\":\"HS256\",\"typ\":\"JWT\"}";
    private static final Base64.Encoder ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder DECODER = Base64.getUrlDecoder();

    private static final Pattern SUB = Pattern.compile("\"sub\":\"(\\d+)\"");
    private static final Pattern ROLE = Pattern.compile("\"role\":\"(ADMIN|USER)\"");
    private static final Pattern EXP = Pattern.compile("\"exp\":(\\d+)");

    private final byte[] secret;
    private final long expirySeconds;
    private final String encodedHeader = encode(HEADER_JSON.getBytes(StandardCharsets.UTF_8));

    public JwtService(@Value("${app.security.jwt-secret}") String secret,
                      @Value("${app.security.jwt-expiry-minutes:60}") long expiryMinutes) {
        if (secret == null || secret.length() < 32) {
            throw new IllegalStateException("app.security.jwt-secret must be at least 32 characters long");
        }
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
        this.expirySeconds = expiryMinutes * 60;
    }

    public String issue(User user) {
        long now = Instant.now().getEpochSecond();
        String payload = "{\"sub\":\"" + user.getId() + "\","
                + "\"role\":\"" + user.getRole().name() + "\","
                + "\"iat\":" + now + ","
                + "\"exp\":" + (now + expirySeconds) + "}";
        String signingInput = encodedHeader + "." + encode(payload.getBytes(StandardCharsets.UTF_8));
        return signingInput + "." + encode(sign(signingInput));
    }

    /** Returns the caller if the token is genuine and not expired, otherwise empty. */
    public Optional<AuthUser> verify(String token) {
        try {
            String[] parts = token.split("\\.", -1);
            if (parts.length != 3 || !parts[0].equals(encodedHeader)) {
                return Optional.empty();
            }
            byte[] expected = sign(parts[0] + "." + parts[1]);
            byte[] actual = DECODER.decode(parts[2]);
            if (!MessageDigest.isEqual(expected, actual)) {
                return Optional.empty();
            }

            String payload = new String(DECODER.decode(parts[1]), StandardCharsets.UTF_8);
            Matcher sub = SUB.matcher(payload);
            Matcher role = ROLE.matcher(payload);
            Matcher exp = EXP.matcher(payload);
            if (!sub.find() || !role.find() || !exp.find()) {
                return Optional.empty();
            }
            if (Long.parseLong(exp.group(1)) <= Instant.now().getEpochSecond()) {
                return Optional.empty();
            }
            return Optional.of(new AuthUser(Long.parseLong(sub.group(1)), Role.valueOf(role.group(1))));
        } catch (IllegalArgumentException e) {
            // bad Base64 or number: not one of our tokens
            return Optional.empty();
        }
    }

    private byte[] sign(String signingInput) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return mac.doFinal(signingInput.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Token signing is not available", e);
        }
    }

    private static String encode(byte[] bytes) {
        return ENCODER.encodeToString(bytes);
    }
}
