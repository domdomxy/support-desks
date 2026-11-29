package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.TicketAttachment;
import com.supportdesk.backend.domain.TicketMessage;
import com.supportdesk.backend.domain.User;
import com.supportdesk.backend.dto.CreateTicketRequest;
import com.supportdesk.backend.exception.NotFoundException;
import com.supportdesk.backend.exception.UnsupportedAttachmentTypeException;
import com.supportdesk.backend.repository.CategoryRepository;
import com.supportdesk.backend.repository.TicketAttachmentRepository;
import com.supportdesk.backend.repository.TicketMessageRepository;
import com.supportdesk.backend.repository.TicketRepository;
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
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;

@SpringBootTest
class TicketAttachmentTest {

    @Autowired TicketService ticketService;
    @Autowired UserRepository users;
    @Autowired CategoryRepository categories;
    @Autowired TicketRepository tickets;
    @Autowired TicketMessageRepository messageRepository;
    @Autowired TicketAttachmentRepository attachmentRepository;
    @Autowired PasswordHasher hasher;

    /** Smallest bytes that really start like a PNG, a JPEG and an MP4 file. */
    private static final byte[] PNG = { (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3 };
    private static final byte[] JPEG = { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 16, 'J', 'F', 'I', 'F' };
    private static final byte[] MP4 = { 0, 0, 0, 24, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm', 0, 0, 2, 0, 'i', 's', 'o', 'm' };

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

        byte[] content = PNG;
        MockMultipartFile file = new MockMultipartFile(
                "files", "invoice.png", "image/png", content);

        TicketMessage sent = ticketService.addMessageWithAttachments(
                ownerAuth, ticket.getId(), "", List.of(file));

        assertEquals("", sent.getBody());
        assertEquals(1, sent.getAttachments().size());
        TicketAttachment meta = sent.getAttachments().get(0);
        assertEquals("invoice.png", meta.getOriginalFilename());
        assertEquals("image/png", meta.getContentType());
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
    void rejectsEverythingThatIsNotAnImageOrAVideo() {
        User owner = createUser("Owner2", Role.USER);
        Long categoryId = categories.findAll().get(0).getId();
        AuthUser ownerAuth = new AuthUser(owner.getId(), Role.USER);

        Ticket ticket = ticketService.create(ownerAuth, new CreateTicketRequest(
                "Upload check", "Testing validation", categoryId));

        List<MockMultipartFile> refused = List.of(
                new MockMultipartFile("files", "malware.exe", "application/octet-stream", new byte[] { 'M', 'Z', 1, 2 }),
                new MockMultipartFile("files", "invoice.pdf", "application/pdf", "%PDF-1.7 hello".getBytes(StandardCharsets.UTF_8)),
                new MockMultipartFile("files", "notes.txt", "text/plain", "plain text".getBytes(StandardCharsets.UTF_8)),
                new MockMultipartFile("files", "logo.svg", "image/svg+xml", "<svg xmlns=\"http://www.w3.org/2000/svg\"/>".getBytes(StandardCharsets.UTF_8)),
                // a program renamed to look like a picture, with a lying content type
                new MockMultipartFile("files", "holiday.png", "image/png", new byte[] { 'M', 'Z', 1, 2, 3 }),
                // a real picture whose name carries another extension
                new MockMultipartFile("files", "photo.txt", "image/png", PNG));

        for (MockMultipartFile file : refused) {
            assertThrows(UnsupportedAttachmentTypeException.class,
                    () -> ticketService.addMessageWithAttachments(ownerAuth, ticket.getId(), "hi", List.of(file)),
                    file.getOriginalFilename());
        }

        // one forbidden file spoils the whole message: nothing is stored, not even the allowed picture
        MockMultipartFile good = new MockMultipartFile("files", "ok.png", "image/png", PNG);
        assertThrows(UnsupportedAttachmentTypeException.class,
                () -> ticketService.addMessageWithAttachments(ownerAuth, ticket.getId(), "hi",
                        List.of(good, refused.get(1))));
        assertEquals(1, ticketService.messagesOf(ownerAuth, ticket.getId()).size()); // only the automated receipt

        assertThrows(IllegalArgumentException.class,
                () -> ticketService.addMessageWithAttachments(ownerAuth, ticket.getId(), "   ", List.of()));
    }

    @Test
    void acceptsImagesAndVideosAndStoresTheDetectedType() {
        User owner = createUser("Owner3", Role.USER);
        Long categoryId = categories.findAll().get(0).getId();
        AuthUser ownerAuth = new AuthUser(owner.getId(), Role.USER);
        Ticket ticket = ticketService.create(ownerAuth, new CreateTicketRequest(
                "Media check", "Pictures and videos are fine", categoryId));

        TicketMessage sent = ticketService.addMessageWithAttachments(ownerAuth, ticket.getId(), "", List.of(
                // the browser said application/octet-stream, the content says JPEG: the content wins
                new MockMultipartFile("files", "photo.jpg", "application/octet-stream", JPEG),
                new MockMultipartFile("files", "clip.mp4", "video/mp4", MP4)));

        assertEquals(2, sent.getAttachments().size());
        assertEquals("image/jpeg", sent.getAttachments().get(0).getContentType());
        assertEquals("video/mp4", sent.getAttachments().get(1).getContentType());
    }

    @Test
    void refusedFilesDoNotCreateATicket() {
        User owner = createUser("Owner4", Role.USER);
        Long categoryId = categories.findAll().get(0).getId();
        AuthUser ownerAuth = new AuthUser(owner.getId(), Role.USER);
        long before = tickets.count();

        MockMultipartFile pdf = new MockMultipartFile(
                "files", "report.pdf", "application/pdf", "%PDF-1.7 hello".getBytes(StandardCharsets.UTF_8));

        assertThrows(UnsupportedAttachmentTypeException.class, () -> ticketService.createWithAttachments(
                ownerAuth, "Bug in billing", "Attached the report as a PDF.", categoryId, List.of(pdf)));
        assertEquals(before, tickets.count());
    }

    @Test
    void createsTicketWithInitialAttachments() {
        User owner = createUser("Creator", Role.USER);
        User admin = createUser("CreatorAdmin", Role.ADMIN);
        Long categoryId = categories.findAll().get(0).getId();

        MockMultipartFile img = new MockMultipartFile(
                "files", "screen.png", "image/png", PNG);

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

    private static final byte[] MP4 = { 0, 0, 0, 24, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm', 0, 0, 2, 0, 'i', 's', 'o', 'm' };

    @Test
    void theFilesSentWithATicketAreListedInItsDetails() {
        User owner = createUser("Owner5", Role.USER);
        User stranger = createUser("Stranger5", Role.USER);
        User admin = createUser("Admin5", Role.ADMIN);
        Long categoryId = categories.findAll().get(0).getId();
        AuthUser ownerAuth = new AuthUser(owner.getId(), Role.USER);

        Ticket created = ticketService.createWithAttachments(ownerAuth, "Broken checkout page",
                "Here is a screenshot and a short video of the problem.", categoryId, List.of(
                        new MockMultipartFile("files", "screen.png", "image/png", PNG),
                        new MockMultipartFile("files", "clip.mp4", "video/mp4", MP4)));

        for (AuthUser viewer : List.of(ownerAuth, new AuthUser(admin.getId(), Role.ADMIN))) {
            List<TicketAttachment> listed = ticketService.details(viewer, created.getId()).attachments();
            assertEquals(List.of("screen.png", "clip.mp4"),
                    listed.stream().map(TicketAttachment::getOriginalFilename).toList());
            assertEquals("image/png", listed.get(0).getContentType());
            assertEquals("video/mp4", listed.get(1).getContentType());
        }
        // somebody else's ticket stays hidden, files included
        assertThrows(NotFoundException.class,
                () -> ticketService.details(new AuthUser(stranger.getId(), Role.USER), created.getId()));
    }

    @Test
    void aTicketWithoutFilesHasNoAttachments() {
        User owner = createUser("Owner6", Role.USER);
        Long categoryId = categories.findAll().get(0).getId();
        AuthUser ownerAuth = new AuthUser(owner.getId(), Role.USER);

        Ticket created = ticketService.create(ownerAuth, new CreateTicketRequest(
                "Plain ticket", "Nothing is attached to this one", categoryId));

        assertTrue(ticketService.details(ownerAuth, created.getId()).attachments().isEmpty());
    }

    @Test
    void filesSentLaterInTheConversationAreNotFilesOfTheTicket() {
        User owner = createUser("Owner7", Role.USER);
        Long categoryId = categories.findAll().get(0).getId();
        AuthUser ownerAuth = new AuthUser(owner.getId(), Role.USER);
        Ticket created = ticketService.create(ownerAuth, new CreateTicketRequest(
                "Chat attachment", "The picture comes in a message", categoryId));

        // even a message with no text, written right after the ticket, stays in the conversation
        ticketService.addMessageWithAttachments(ownerAuth, created.getId(), "",
                List.of(new MockMultipartFile("files", "late.png", "image/png", PNG)));

        assertTrue(ticketService.details(ownerAuth, created.getId()).attachments().isEmpty());
    }

    @Test
    void ticketsCreatedBeforeTheMarkExistedStillShowTheirFiles() {
        User owner = createUser("Owner8", Role.USER);
        Long categoryId = categories.findAll().get(0).getId();
        AuthUser ownerAuth = new AuthUser(owner.getId(), Role.USER);
        Ticket created = ticketService.create(ownerAuth, new CreateTicketRequest(
                "Old ticket", "Created before the mark existed", categoryId));

        // what an old row looks like: a message with no text and no mark, written with the ticket
        TicketMessage old = messageRepository.save(new TicketMessage(created.getId(), owner, ""));
        attachmentRepository.save(new TicketAttachment(created.getId(), old.getId(), "old.png", "image/png", PNG));

        List<TicketAttachment> listed = ticketService.details(ownerAuth, created.getId()).attachments();
        assertEquals(List.of("old.png"), listed.stream().map(TicketAttachment::getOriginalFilename).toList());
    }

    private User createUser(String name, Role role) {
        String email = name.toLowerCase() + "-" + UUID.randomUUID() + "@test.local";
        return users.save(new User(name, email, hasher.hash("Test12345!"), role));
    }
}
