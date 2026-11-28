package com.supportdesk.backend.dto;

import com.supportdesk.backend.domain.Ticket;

import java.util.List;

/**
 * One page of the ticket list, with what the UI needs to draw the pagination.
 * {@code page} starts at 0 and is the page really returned (a page past the end is brought back to the last one).
 */
public record TicketPage(
        List<Ticket> items,
        int page,
        int size,
        long totalItems,
        int totalPages
) {
}
