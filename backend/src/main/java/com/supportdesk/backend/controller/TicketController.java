package com.supportdesk.backend.controller;

import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.dto.CreateTicketRequest;
import com.supportdesk.backend.dto.TicketDetails;
import com.supportdesk.backend.dto.UpdateStatusRequest;
import com.supportdesk.backend.service.TicketService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/tickets")
public class TicketController {

    private final TicketService service;

    public TicketController(TicketService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<Ticket> create(@Valid @RequestBody CreateTicketRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request));
    }

    @GetMapping
    public List<Ticket> list(@RequestParam(required = false) Status status,
                             @RequestParam(required = false) Priority priority) {
        return service.list(status, priority);
    }

    @GetMapping("/{id}")
    public TicketDetails get(@PathVariable Long id) {
        return service.details(id);
    }

    @PatchMapping("/{id}/status")
    public Ticket updateStatus(@PathVariable Long id, @Valid @RequestBody UpdateStatusRequest request) {
        return service.changeStatus(id, request.status());
    }
}
