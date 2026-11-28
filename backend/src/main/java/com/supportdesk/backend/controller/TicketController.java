package com.supportdesk.backend.controller;

import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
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
import org.springframework.http.HttpStatus;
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
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** The caller comes from AuthenticationFilter (request attribute), never from the request body. */
@RestController
@RequestMapping("/api/tickets")
public class TicketController {

    private final TicketService service;

    public TicketController(TicketService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<Ticket> create(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                         @Valid @RequestBody CreateTicketRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(caller, request));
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
}
