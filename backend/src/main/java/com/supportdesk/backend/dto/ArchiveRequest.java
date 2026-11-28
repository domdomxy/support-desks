package com.supportdesk.backend.dto;

import jakarta.validation.constraints.NotNull;

/** true = move the ticket to the owner's archive, false = bring it back. */
public record ArchiveRequest(
        @NotNull Boolean archived
) {
}
