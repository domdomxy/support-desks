package com.supportdesk.backend.dto;

import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.TicketHistory;

import java.util.List;

/** Ticket + its audit trail + the statuses the workflow currently allows. */
public record TicketDetails(
        Ticket ticket,
        List<TicketHistory> history,
        List<Status> allowedTransitions
) {
}
