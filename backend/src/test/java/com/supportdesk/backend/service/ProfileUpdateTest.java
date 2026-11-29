package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.TicketMessage;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.UpdateProfileRequest;
import com.supportdesk.backend.dto.UserResponse;
import com.supportdesk.backend.exception.ConflictException;
import com.supportdesk.backend.exception.ForbiddenException;
import com.supportdesk.backend.repository.TicketMessageRepository;
import com.supportdesk.backend.repository.TicketRepository;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.security.PasswordHasher;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest
class ProfileUpdateTest {

    private static final String PASSWORD = "Secret12345!";

    @Autowired AccountService accounts;
    @Autowired UserRepository users;
    @Autowired TicketRepository tickets;
    @Autowired TicketMessageRepository messages;
    @Autowired PasswordHasher hasher;

    @Test
    void aUserCanChangeTheirNameWithoutThePasswordAndOldConversationsFollow() {
        User amira = newUser(Role.USER);
        Ticket ticket = newTicket(amira);
        Long messageId = messages.save(new TicketMessage(ticket.getId(), amira, "Hello")).getId();

        UserResponse updated = accounts.updateProfile(caller(amira), new UpdateProfileRequest("  Amira   B ", amira.getEmail(), null));

        assertEquals("Amira B", updated.name());
        assertEquals("Amira B", users.findById(amira.getId()).orElseThrow().getName());
        assertEquals("Amira B", tickets.findById(ticket.getId()).orElseThrow().getRequesterName());
        assertEquals("Amira B", messages.findById(messageId).orElseThrow().getAuthorName());
    }

    @Test
    void changingTheEmailNeedsTheCurrentPasswordAndUpdatesTheTickets() {
        User amira = newUser(Role.USER);
        Ticket ticket = newTicket(amira);
        String fresh = UUID.randomUUID() + "@Example.com";

        assertThrows(IllegalArgumentException.class,
                () -> accounts.updateProfile(caller(amira), new UpdateProfileRequest(amira.getName(), fresh, "")));
        assertThrows(ForbiddenException.class,
                () -> accounts.updateProfile(caller(amira), new UpdateProfileRequest(amira.getName(), fresh, "wrong")));

        UserResponse updated = accounts.updateProfile(caller(amira), new UpdateProfileRequest(amira.getName(), fresh, PASSWORD));

        assertEquals(fresh.toLowerCase(), updated.email());
        assertEquals(fresh.toLowerCase(), tickets.findById(ticket.getId()).orElseThrow().getRequesterEmail());
    }

    @Test
    void anEmailThatBelongsToSomebodyElseIsRefused() {
        User amira = newUser(Role.USER);
        User youssef = newUser(Role.USER);

        assertThrows(ConflictException.class, () -> accounts.updateProfile(caller(amira),
                new UpdateProfileRequest(amira.getName(), youssef.getEmail(), PASSWORD)));
        assertEquals(amira.getEmail(), users.findById(amira.getId()).orElseThrow().getEmail());
    }

    @Test
    void adminProfilesAreReadOnly() {
        User admin = newUser(Role.ADMIN);

        assertThrows(ForbiddenException.class, () -> accounts.updateProfile(caller(admin),
                new UpdateProfileRequest("New name", admin.getEmail(), null)));
        assertEquals(admin.getName(), users.findById(admin.getId()).orElseThrow().getName());
    }

    private AuthUser caller(User user) {
        return new AuthUser(user.getId(), user.getRole());
    }

    private User newUser(Role role) {
        String email = UUID.randomUUID() + "@example.com";
        return users.save(new User("Test " + role, email, hasher.hash(PASSWORD), role));
    }

    private Ticket newTicket(User owner) {
        Ticket ticket = new Ticket();
        ticket.setOwnerId(owner.getId());
        ticket.setRequesterName(owner.getName());
        ticket.setRequesterEmail(owner.getEmail());
        ticket.setTitle("Printer broken");
        ticket.setDescription("It does not print");
        ticket.setStatus(Status.NEW);
        ticket.setPriority(Priority.MEDIUM);
        return tickets.save(ticket);
    }
}
