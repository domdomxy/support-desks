package com.supportdesk.backend.dto;

import com.supportdesk.backend.domain.Category;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * What the user sends: what the ticket is about and which category it belongs to.
 * No owner, priority or status here: the owner comes from the login token,
 * the rest is decided by the Java side.
 */
public record CreateTicketRequest(
        @NotBlank @Size(min = 5, max = 120) String title,
        @NotBlank @Size(min = 10, max = 2000) String description,
        @NotNull Category category
) {
}
