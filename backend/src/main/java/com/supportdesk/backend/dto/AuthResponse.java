package com.supportdesk.backend.dto;

public record AuthResponse(String token, UserResponse user) {
}
