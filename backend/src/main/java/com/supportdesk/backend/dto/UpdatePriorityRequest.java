package com.supportdesk.backend.dto;

import com.supportdesk.backend.domain.Priority;
import jakarta.validation.constraints.NotNull;

public record UpdatePriorityRequest(@NotNull Priority priority) {
}
