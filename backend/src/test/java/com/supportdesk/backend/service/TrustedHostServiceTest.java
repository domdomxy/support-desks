package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.exception.ConflictException;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.security.PasswordHasher;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class TrustedHostServiceTest {

    @Autowired TrustedHostService trusted;
    @Autowired UserRepository users;
    @Autowired PasswordHasher hasher;
    @Autowired AuthService auth;

    @Test
    void trustingASiteKeepsItOnTheAccountAndSortsTheList() {
        AuthUser amira = caller(newUser());

        trusted.trust(amira, "Docs.Example.com.");
        trusted.trust(amira, "example.com");
        var response = trusted.trust(amira, "example.com"); // again: still once

        assertEquals(List.of("docs.example.com", "example.com"), response.hosts());
        assertEquals(List.of("docs.example.com", "example.com"), auth.me(amira).trustedHosts());
    }

    @Test
    void theListBelongsToOneAccountOnly() {
        AuthUser amira = caller(newUser());
        AuthUser youssef = caller(newUser());

        trusted.trust(amira, "example.com");

        assertTrue(auth.me(youssef).trustedHosts().isEmpty());
    }

    @Test
    void aSiteCanBeRemovedAgainOrAllAtOnce() {
        AuthUser amira = caller(newUser());
        trusted.trust(amira, "a.example.com");
        trusted.trust(amira, "b.example.com");

        assertEquals(List.of("b.example.com"), trusted.revoke(amira, "A.example.com").hosts());
        assertEquals(List.of("b.example.com"), trusted.revoke(amira, "never-trusted.example").hosts());
        assertTrue(trusted.revokeAll(amira).hosts().isEmpty());
        assertTrue(auth.me(amira).trustedHosts().isEmpty());
    }

    @Test
    void thingsThatAreNotHostNamesAreRefused() {
        AuthUser amira = caller(newUser());

        for (String bad : List.of("", "   ", "-bad.example", "exa mple.com", "example.com/path",
                "https://example.com", "user@example.com", "exa_mple.com", "a".repeat(64) + ".com")) {
            assertThrows(IllegalArgumentException.class, () -> trusted.trust(amira, bad), "accepted: " + bad);
        }
        assertTrue(auth.me(amira).trustedHosts().isEmpty());
    }

    @Test
    void ipAddressesAreAcceptedAsTheyAppearInALink() {
        AuthUser amira = caller(newUser());

        trusted.trust(amira, "192.168.0.10");
        trusted.trust(amira, "[::1]");

        assertEquals(List.of("192.168.0.10", "[::1]"), auth.me(amira).trustedHosts());
    }

    @Test
    void thereIsALimitSoTheListCannotGrowWithoutEnd() {
        AuthUser amira = caller(newUser());
        for (int i = 0; i < TrustedHostService.MAX; i++) {
            trusted.trust(amira, "site" + i + ".example.com");
        }

        assertThrows(ConflictException.class, () -> trusted.trust(amira, "one-too-many.example.com"));
        assertEquals(TrustedHostService.MAX, auth.me(amira).trustedHosts().size());
        assertFalse(auth.me(amira).trustedHosts().contains("one-too-many.example.com"));
    }

    private User newUser() {
        return users.save(new User("Test", UUID.randomUUID() + "@example.com", hasher.hash("Secret12345!"), Role.USER));
    }

    private AuthUser caller(User user) {
        return new AuthUser(user.getId(), user.getRole());
    }
}
