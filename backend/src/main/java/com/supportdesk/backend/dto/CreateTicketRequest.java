package com.supportdesk.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * What the user sends. Note: no priority and no status here.
 * Those are decided by the Java side (see the pipeline package).
 */
public record CreateTicketRequest(
        @NotBlank @Size(min = 5, max = 120) String title,
        @NotBlank @Size(min = 10, max = 2000) String description,
        @NotBlank @Size(max = 100) String requesterName,
        @NotBlank @Email @Size(max = 150) String requesterEmail
) {
}
