package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.AuthResponse;
import com.supportdesk.backend.dto.LoginRequest;
import com.supportdesk.backend.dto.RegisterRequest;
import com.supportdesk.backend.dto.UserResponse;
import com.supportdesk.backend.exception.ConflictException;
import com.supportdesk.backend.exception.UnauthorizedException;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.security.JwtService;
import com.supportdesk.backend.security.PasswordHasher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.Optional;

@Service
public class AuthService {

    private final UserRepository users;
    private final PasswordHasher hasher;
    private final JwtService jwt;

    /** Checked when the e-mail is unknown, so "no such user" takes as long as "wrong password". */
    private final String dummyHash;

    public AuthService(UserRepository users, PasswordHasher hasher, JwtService jwt) {
        this.users = users;
        this.hasher = hasher;
        this.jwt = jwt;
        this.dummyHash = hasher.hash("not-a-real-password");
    }

    /** Public sign-up always creates a normal user. Admins are never created through the API. */
    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String email = normalizeEmail(request.email());
        if (users.existsByEmail(email)) {
            throw new ConflictException("An account with this email already exists");
        }
        String name = request.name().trim().replaceAll("\\s+", " ");
        User saved = users.save(new User(name, email, hasher.hash(request.password()), Role.USER));
        return respond(saved);
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        Optional<User> found = users.findByEmail(normalizeEmail(request.email()));
        if (found.isEmpty()) {
            hasher.verify(request.password(), dummyHash);
            throw invalidCredentials();
        }
        User user = found.get();
        if (!hasher.verify(request.password(), user.getPasswordHash())) {
            throw invalidCredentials();
        }
        return respond(user);
    }

    @Transactional(readOnly = true)
    public UserResponse me(AuthUser caller) {
        return users.findById(caller.id())
                .map(UserResponse::from)
                .orElseThrow(() -> new UnauthorizedException("This account no longer exists"));
    }

    private AuthResponse respond(User user) {
        return new AuthResponse(jwt.issue(user), UserResponse.from(user));
    }

    private UnauthorizedException invalidCredentials() {
        return new UnauthorizedException("Invalid email or password");
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
