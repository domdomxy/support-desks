package com.supportdesk.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** The name of a category, used both to create one and to rename one. */
public record CategoryRequest(
        @NotBlank @Size(min = 2, max = 50) String name
) {
}
