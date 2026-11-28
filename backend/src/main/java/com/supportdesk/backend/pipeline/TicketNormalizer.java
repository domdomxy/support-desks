package com.supportdesk.backend.pipeline;

import com.supportdesk.backend.domain.Ticket;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/** Step 1: clean up user input (extra spaces, e-mail case). */
@Component
@Order(1)
public class TicketNormalizer implements TicketProcessor {

    @Override
    public void process(Ticket ticket) {
        ticket.setTitle(collapse(ticket.getTitle()));
        ticket.setDescription(ticket.getDescription().trim());
        ticket.setRequesterName(collapse(ticket.getRequesterName()));
        ticket.setRequesterEmail(ticket.getRequesterEmail().trim().toLowerCase());
    }

    private String collapse(String value) {
        return value.trim().replaceAll("\\s+", " ");
    }
}
