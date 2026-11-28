package com.supportdesk.backend.controller;

import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.TicketAttachment;
import com.supportdesk.backend.domain.TicketMessage;
import com.supportdesk.backend.dto.ArchiveRequest;
import com.supportdesk.backend.dto.CreateMessageRequest;
import com.supportdesk.backend.dto.CreateTicketRequest;
import com.supportdesk.backend.dto.TicketDetails;
import com.supportdesk.backend.dto.TicketPage;
import com.supportdesk.backend.dto.UpdatePriorityRequest;
import com.supportdesk.backend.dto.UpdateStatusRequest;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.service.TicketService;
import jakarta.validation.Valid;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;

/** The caller comes from AuthenticationFilter (request attribute), never from the request body. */
@RestController
@RequestMapping("/api/tickets")
public class TicketController {

    private static final Set<String> INLINE_IMAGE_TYPES = Set.of(
            "image/png", "image/jpeg", "image/gif", "image/webp"
    );

    private final TicketService service;

    public TicketController(TicketService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<Ticket> create(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                         @Valid @RequestBody CreateTicketRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(caller, request));
    }

    @PostMapping(value = "/with-attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Ticket> createWithAttachments(
            @RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
            @RequestParam("title") String title,
            @RequestParam("description") String description,
            @RequestParam("categoryId") Long categoryId,
            @RequestPart(value = "files", required = false) List<MultipartFile> files) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.createWithAttachments(caller, title, description, categoryId, files));
    }

    @GetMapping
    public TicketPage list(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                           @RequestParam(required = false) Status status,
                           @RequestParam(required = false) Priority priority,
                           @RequestParam(required = false) Long categoryId,
                           @RequestParam(defaultValue = "false") boolean archived,
                           @RequestParam(name = "q", required = false) String search,
                           @RequestParam(required = false) String sort,
                           @RequestParam(defaultValue = "0") int page,
                           @RequestParam(defaultValue = "10") int size) {
        return service.list(caller, status, priority, categoryId, archived, search, sort, page, size);
    }

    @GetMapping("/{id}")
    public TicketDetails get(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                             @PathVariable Long id) {
        return service.details(caller, id);
    }

    @PatchMapping("/{id}/status")
    public Ticket updateStatus(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                               @PathVariable Long id,
                               @Valid @RequestBody UpdateStatusRequest request) {
        return service.changeStatus(caller, id, request.status());
    }

    @PatchMapping("/{id}/priority")
    public Ticket updatePriority(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                 @PathVariable Long id,
                                 @Valid @RequestBody UpdatePriorityRequest request) {
        return service.changePriority(caller, id, request.priority());
    }

    @PatchMapping("/{id}/archive")
    public Ticket archive(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                          @PathVariable Long id,
                          @Valid @RequestBody ArchiveRequest request) {
        return service.archive(caller, id, request.archived());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                       @PathVariable Long id) {
        service.deleteForOwner(caller, id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/messages")
    public List<TicketMessage> messages(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                        @PathVariable Long id) {
        return service.messagesOf(caller, id);
    }

    @PostMapping("/{id}/messages")
    public ResponseEntity<TicketMessage> addMessage(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                                    @PathVariable Long id,
                                                    @Valid @RequestBody CreateMessageRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.addMessage(caller, id, request));
    }

    @PostMapping(value = "/{id}/messages/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<TicketMessage> addMessageWithAttachments(
            @RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
            @PathVariable Long id,
            @RequestParam(value = "body", required = false) String body,
            @RequestPart(value = "files", required = false) List<MultipartFile> files) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.addMessageWithAttachments(caller, id, body, files));
    }

    @GetMapping("/{id}/attachments/{attachmentId}")
    public ResponseEntity<byte[]> downloadAttachment(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                                     @PathVariable Long id,
                                                     @PathVariable Long attachmentId) {
        TicketAttachment attachment = service.getAttachment(caller, id, attachmentId);
        MediaType mediaType;
        try {
            mediaType = MediaType.parseMediaType(attachment.getContentType());
        } catch (IllegalArgumentException ex) {
            mediaType = MediaType.APPLICATION_OCTET_STREAM;
        }
        boolean inline = INLINE_IMAGE_TYPES.contains(attachment.getContentType().toLowerCase());
        ContentDisposition disposition = (inline ? ContentDisposition.inline() : ContentDisposition.attachment())
                .filename(attachment.getOriginalFilename(), StandardCharsets.UTF_8)
                .build();
        return ResponseEntity.ok()
                .contentType(mediaType)
                .contentLength(attachment.getSizeBytes())
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(attachment.getData());
    }
}
