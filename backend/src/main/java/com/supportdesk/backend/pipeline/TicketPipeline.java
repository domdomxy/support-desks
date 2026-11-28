package com.supportdesk.backend.pipeline;

import com.supportdesk.backend.domain.Ticket;
import org.springframework.stereotype.Component;

import java.util.List;

/** Runs every TicketProcessor, in order, on a new ticket. */
@Component
public class TicketPipeline {

    private final List<TicketProcessor> processors;

    public TicketPipeline(List<TicketProcessor> processors) {
        this.processors = processors;
    }

    public void run(Ticket ticket) {
        for (TicketProcessor processor : processors) {
            processor.process(ticket);
        }
    }
}
