package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.dto.CreateTicketRequest;
import com.supportdesk.backend.dto.TicketDetails;
import com.supportdesk.backend.exception.NotFoundException;
import com.supportdesk.backend.pipeline.StatusWorkflow;
import com.supportdesk.backend.pipeline.TicketPipeline;
import com.supportdesk.backend.repository.TicketRepository;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class TicketService {

    private final TicketRepository tickets;
    private final TicketPipeline pipeline;
    private final StatusWorkflow workflow;
    private final AuditService audit;

    public TicketService(TicketRepository tickets, TicketPipeline pipeline,
                         StatusWorkflow workflow, AuditService audit) {
        this.tickets = tickets;
        this.pipeline = pipeline;
        this.workflow = workflow;
        this.audit = audit;
    }

    @Transactional
    public Ticket create(CreateTicketRequest request) {
        Ticket ticket = new Ticket();
        ticket.setTitle(request.title());
        ticket.setDescription(request.description());
        ticket.setRequesterName(request.requesterName());
        ticket.setRequesterEmail(request.requesterEmail());
        ticket.setStatus(Status.NEW);
        ticket.setPriority(Priority.MEDIUM);

        pipeline.run(ticket); // normalize + classify priority

        Ticket saved = tickets.save(ticket);
        audit.record(saved.getId(), "CREATED",
                "Ticket created, priority set to " + saved.getPriority() + " automatically");
        return saved;
    }

    @Transactional(readOnly = true)
    public List<Ticket> list(Status status, Priority priority) {
        Sort newestFirst = Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id"));
        return tickets.findAll(newestFirst).stream()
                .filter(t -> status == null || t.getStatus() == status)
                .filter(t -> priority == null || t.getPriority() == priority)
                .toList();
    }

    @Transactional(readOnly = true)
    public TicketDetails details(Long id) {
        Ticket ticket = find(id);
        return new TicketDetails(ticket, audit.historyOf(id), workflow.allowedFrom(ticket.getStatus()));
    }

    @Transactional
    public Ticket changeStatus(Long id, Status next) {
        Ticket ticket = find(id);
        Status previous = ticket.getStatus();
        workflow.validate(previous, next);

        ticket.setStatus(next);
        Ticket saved = tickets.save(ticket);
        audit.record(id, "STATUS_CHANGED", previous + " -> " + next);
        return saved;
    }

    private Ticket find(Long id) {
        return tickets.findById(id)
                .orElseThrow(() -> new NotFoundException("Ticket " + id + " not found"));
    }
}
