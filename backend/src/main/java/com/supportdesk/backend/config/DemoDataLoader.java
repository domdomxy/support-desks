package com.supportdesk.backend.config;

import com.supportdesk.backend.domain.Category;
import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.CreateTicketRequest;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.security.PasswordHasher;
import com.supportdesk.backend.service.TicketService;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Creates two demo users with a few tickets each, so both views have content.
 * Both accounts use the password "Password123!". Disable with app.seed-demo-data=false.
 */
@Component
@ConditionalOnProperty(name = "app.seed-demo-data", havingValue = "true")
public class DemoDataLoader implements CommandLineRunner {

    private static final String DEMO_PASSWORD = "Password123!";

    private final UserRepository users;
    private final PasswordHasher hasher;
    private final TicketService tickets;

    public DemoDataLoader(UserRepository users, PasswordHasher hasher, TicketService tickets) {
        this.users = users;
        this.hasher = hasher;
        this.tickets = tickets;
    }

    @Override
    public void run(String... args) {
        AuthUser amira = demoUser("Amira Ben Salah", "amira@example.com");
        AuthUser youssef = demoUser("Youssef Trabelsi", "youssef@example.com");

        tickets.create(amira, new CreateTicketRequest(
                "Website is down for all customers",
                "Since 9am every page returns an error. This is urgent, we are losing orders.",
                Category.TECHNICAL));
        tickets.create(amira, new CreateTicketRequest(
                "Profile picture not saved",
                "When I upload a new profile picture and refresh, the old one comes back.",
                Category.ACCOUNT));
        tickets.create(youssef, new CreateTicketRequest(
                "How to export my invoices?",
                "I have a question about exporting last year's invoices to PDF.",
                Category.BILLING));
        tickets.create(youssef, new CreateTicketRequest(
                "Possible data breach on my account",
                "I received a login alert from a country I have never visited.",
                Category.ACCOUNT));
    }

    private AuthUser demoUser(String name, String email) {
        User user = users.findByEmail(email)
                .orElseGet(() -> users.save(new User(name, email, hasher.hash(DEMO_PASSWORD), Role.USER)));
        return new AuthUser(user.getId(), user.getRole());
    }
}
