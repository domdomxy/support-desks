package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.TicketHistory;
import com.supportdesk.backend.repository.TicketHistoryRepository;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class AuditService {

    private final TicketHistoryRepository repository;

    public AuditService(TicketHistoryRepository repository) {
        this.repository = repository;
    }

    public void record(Long ticketId, String action, String details) {
        repository.save(new TicketHistory(ticketId, action, details));
    }

    public List<TicketHistory> historyOf(Long ticketId) {
        return repository.findByTicketIdOrderByCreatedAtAscIdAsc(ticketId);
    }
}
