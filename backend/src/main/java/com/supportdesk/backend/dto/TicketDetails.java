package com.supportdesk.backend.dto;

import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.domain.TicketAttachment;
import com.supportdesk.backend.domain.TicketHistory;

import java.util.List;

/**
 * Ticket + its audit trail + the statuses the workflow currently allows + the files that were sent with the
 * ticket itself (the ones attached when it was created). Files sent later, inside messages, stay in the conversation.
 * The files' content is not part of this response: the page fetches each one from the download endpoint.
 */
public record TicketDetails(
        Ticket ticket,
        List<TicketHistory> history,
        List<Status> allowedTransitions,
        List<TicketAttachment> attachments
) {
}
