package com.supportdesk.backend.dto;

import jakarta.validation.constraints.NotNull;

/** true = move the ticket to the caller's archive (a user's or the admins'), false = bring it back. */
public record ArchiveRequest(
        @NotNull Boolean archived
) {
}
