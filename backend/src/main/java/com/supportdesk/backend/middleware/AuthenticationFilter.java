package com.supportdesk.backend.middleware;

import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.security.JwtService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Optional;

/**
 * Middleware #2: every /api request must carry "Authorization: Bearer <token>".
 * A valid token identifies the caller (id and role), which is stored on the request
 * for the controllers. Only login and register are public. Missing or bad token -> 401.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
public class AuthenticationFilter extends OncePerRequestFilter {

    private static final String BEARER = "Bearer ";

    private final JwtService jwt;

    public AuthenticationFilter(JwtService jwt) {
        this.jwt = jwt;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String uri = request.getRequestURI();
        if (!uri.startsWith("/api/")) {
            return true;
        }
        boolean publicEndpoint = "POST".equalsIgnoreCase(request.getMethod())
                && (uri.equals("/api/auth/login") || uri.equals("/api/auth/register")
                || uri.equals("/api/auth/forgot-password") || uri.equals("/api/auth/reset-password"));
        return publicEndpoint;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header == null || !header.regionMatches(true, 0, BEARER, 0, BEARER.length())) {
            JsonErrorWriter.write(response, HttpServletResponse.SC_UNAUTHORIZED, "Authentication required");
            return;
        }

        Optional<AuthUser> caller = jwt.verify(header.substring(BEARER.length()).trim());
        if (caller.isEmpty()) {
            JsonErrorWriter.write(response, HttpServletResponse.SC_UNAUTHORIZED, "Invalid or expired token");
            return;
        }

        request.setAttribute(AuthUser.REQUEST_ATTRIBUTE, caller.get());
        chain.doFilter(request, response);
    }
}
