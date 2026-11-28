package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.TicketAttachment;
import com.supportdesk.backend.domain.TicketMessage;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.CreateTicketRequest;
import com.supportdesk.backend.exception.NotFoundException;
import com.supportdesk.backend.repository.CategoryRepository;
import com.supportdesk.backend.repository.UserRepository;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.security.PasswordHasher;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest
class TicketAttachmentTest {

    @Autowired TicketService ticketService;
    @Autowired UserRepository users;
    @Autowired CategoryRepository categories;
    @Autowired PasswordHasher hasher;

    @Test
    void uploadsAndDownloadsAttachmentsWithAccessControl() {
        User owner = createUser("Owner", Role.USER);
        User stranger = createUser("Stranger", Role.USER);
        User admin = createUser("Admin", Role.ADMIN);
        Long categoryId = categories.findAll().get(0).getId();

        AuthUser ownerAuth = new AuthUser(owner.getId(), Role.USER);
        AuthUser strangerAuth = new AuthUser(stranger.getId(), Role.USER);
        AuthUser adminAuth = new AuthUser(admin.getId(), Role.ADMIN);

        Ticket ticket = ticketService.create(ownerAuth, new CreateTicketRequest(
                "Invoice screenshot", "See attached file", categoryId));

        byte[] content = "hello-pdf-bytes".getBytes(StandardCharsets.UTF_8);
        MockMultipartFile file = new MockMultipartFile(
                "files", "invoice.pdf", "application/pdf", content);

        TicketMessage sent = ticketService.addMessageWithAttachments(
                ownerAuth, ticket.getId(), "", List.of(file));

        assertEquals("", sent.getBody());
        assertEquals(1, sent.getAttachments().size());
        TicketAttachment meta = sent.getAttachments().get(0);
        assertEquals("invoice.pdf", meta.getOriginalFilename());
        assertEquals("application/pdf", meta.getContentType());
        assertEquals(content.length, meta.getSizeBytes());

        List<TicketMessage> thread = ticketService.messagesOf(adminAuth, ticket.getId());
        TicketMessage loaded = thread.stream()
                .filter(m -> m.getId().equals(sent.getId()))
                .findFirst()
                .orElseThrow();
        assertEquals(1, loaded.getAttachments().size());

        TicketAttachment downloaded = ticketService.getAttachment(adminAuth, ticket.getId(), meta.getId());
        assertNotNull(downloaded);
        assertArrayEquals(content, downloaded.getData());

        assertThrows(NotFoundException.class,
                () -> ticketService.getAttachment(strangerAuth, ticket.getId(), meta.getId()));
    }

    @Test
    void rejectsDangerousExtensionsAndEmptySubmissions() {
        User owner = createUser("Owner2", Role.USER);
        Long categoryId = categories.findAll().get(0).getId();
        AuthUser ownerAuth = new AuthUser(owner.getId(), Role.USER);

        Ticket ticket = ticketService.create(ownerAuth, new CreateTicketRequest(
                "Upload check", "Testing validation", categoryId));

        MockMultipartFile exe = new MockMultipartFile(
                "files", "malware.exe", "application/octet-stream", new byte[] { 1, 2, 3 });

        assertThrows(IllegalArgumentException.class,
                () -> ticketService.addMessageWithAttachments(ownerAuth, ticket.getId(), "hi", List.of(exe)));

        assertThrows(IllegalArgumentException.class,
                () -> ticketService.addMessageWithAttachments(ownerAuth, ticket.getId(), "   ", List.of()));
    }

    @Test
    void createsTicketWithInitialAttachments() {
        User owner = createUser("Creator", Role.USER);
        User admin = createUser("CreatorAdmin", Role.ADMIN);
        Long categoryId = categories.findAll().get(0).getId();

        MockMultipartFile img = new MockMultipartFile(
                "files", "screen.png", "image/png", new byte[] { 10, 20, 30 });

        Ticket created = ticketService.createWithAttachments(
                new AuthUser(owner.getId(), Role.USER),
                "Bug in billing",
                "Attached a screenshot of the error page.",
                categoryId,
                List.of(img));

        List<TicketMessage> thread = ticketService.messagesOf(
                new AuthUser(admin.getId(), Role.ADMIN), created.getId());
        assertEquals(2, thread.size()); // automated receipt + initial attachment message
        assertEquals(1, thread.get(1).getAttachments().size());
        assertEquals("screen.png", thread.get(1).getAttachments().get(0).getOriginalFilename());
    }

    private User createUser(String name, Role role) {
        String email = name.toLowerCase() + "-" + UUID.randomUUID() + "@test.local";
        return users.save(new User(name, email, hasher.hash("Test12345!"), role));
    }
}
