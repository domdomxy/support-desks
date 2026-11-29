package com.supportdesk.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * The editable part of a normal user's profile. The current password is only needed (and only checked)
 * when the e-mail address changes, because the e-mail is what they sign in with.
 */
public record UpdateProfileRequest(
        @NotBlank @Size(max = 100) String name,
        @NotBlank @Email @Size(max = 150) String email,
        @Size(max = 100) String currentPassword
) {
}
