package com.supportdesk.backend.dto;

import com.supportdesk.backend.domain.Status;
import jakarta.validation.constraints.NotNull;

public record UpdateStatusRequest(@NotNull Status status) {
}
