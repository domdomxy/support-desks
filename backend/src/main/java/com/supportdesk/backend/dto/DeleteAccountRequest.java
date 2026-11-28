package com.supportdesk.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Deleting an account needs the password again, so a stolen token alone cannot do it. */
public record DeleteAccountRequest(
        @NotBlank @Size(max = 100) String password
) {
}
