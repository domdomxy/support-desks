package com.supportdesk.backend.dto;

import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.domain.User;

/** The public view of an account (no password hash). */
public record UserResponse(Long id, String name, String email, Role role) {

    public static UserResponse from(User user) {
        return new UserResponse(user.getId(), user.getName(), user.getEmail(), user.getRole());
    }
}
