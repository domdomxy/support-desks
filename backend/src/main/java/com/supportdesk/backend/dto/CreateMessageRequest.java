package com.supportdesk.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Only the text. The author comes from the login token. */
public record CreateMessageRequest(
        @NotBlank @Size(max = 2000) String body
) {
}
