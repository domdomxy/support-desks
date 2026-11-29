package com.supportdesk.backend.dto;

import com.supportdesk.backend.domain.Role;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** A quick reply, used both to create one and to change one. */
public record QuickReplyRequest(
        @NotNull Role audience,
        @NotBlank @Size(max = 60) String label,
        @NotBlank @Size(max = 2000) String text
) {
}
