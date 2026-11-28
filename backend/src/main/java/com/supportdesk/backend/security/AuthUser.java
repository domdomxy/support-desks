package com.supportdesk.backend.security;

import com.supportdesk.backend.domain.Role;

/** Who is making the current request, as proven by a valid token. */
public record AuthUser(Long id, Role role) {

    /** Name of the request attribute where AuthenticationFilter stores the caller. */
    public static final String REQUEST_ATTRIBUTE = "authUser";

    public boolean isAdmin() {
        return role == Role.ADMIN;
    }
}
