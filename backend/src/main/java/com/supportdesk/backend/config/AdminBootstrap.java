package com.supportdesk.backend.config;

import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.PasswordHasher;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Creates the admin account at startup if it does not exist yet.
 * Admins cannot register through the API. Change the password in application.properties
 * or set the APP_ADMIN_PASSWORD environment variable.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 2) // after the categories and quick replies, before the demo data (which writes as the admin)
public class AdminBootstrap implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

    private final UserRepository users;
    private final PasswordHasher hasher;
    private final String name;
    private final String email;
    private final String password;

    public AdminBootstrap(UserRepository users, PasswordHasher hasher,
                          @Value("${app.admin.name}") String name,
                          @Value("${app.admin.email}") String email,
                          @Value("${app.admin.password}") String password) {
        this.users = users;
        this.hasher = hasher;
        this.name = name;
        this.email = email.trim().toLowerCase();
        this.password = password;
    }

    @Override
    public void run(String... args) {
        if (!users.existsByEmail(email)) {
            users.save(new User(name, email, hasher.hash(password), Role.ADMIN));
            log.info("Admin account created: {}", email);
        }
    }
}
