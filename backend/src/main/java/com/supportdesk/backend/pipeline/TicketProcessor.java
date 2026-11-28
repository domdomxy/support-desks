package com.supportdesk.backend.pipeline;

import com.supportdesk.backend.domain.Ticket;

/**
 * One step of the ticket processing pipeline. Every implementation that is a
 * Spring bean is picked up automatically and run in @Order sequence.
 */
public interface TicketProcessor {

    void process(Ticket ticket);
}
