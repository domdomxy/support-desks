package com.supportdesk.backend.middleware;

import com.supportdesk.backend.security.AuthUser;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Middleware #3: limits how often a client can create tickets, log in, register, ask for or use a password reset link, edit or delete the account or post messages
 * (fixed window, in memory). Logged-in callers are counted per user, others per IP address.
 * Over the limit -> 429 with a Retry-After header.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 30)
public class RateLimitFilter extends OncePerRequestFilter {

    private static final Set<String> LIMITED_POSTS =
            Set.of("/api/tickets", "/api/auth/login", "/api/auth/register",
                    "/api/auth/forgot-password", "/api/auth/reset-password");

    /** Deleting an account, and changing the e-mail, check the password, so they are limited like login. */
    private static final String DELETE_ACCOUNT_PATH = "/api/auth/me";
    private static final String PROFILE_PATH = "/api/auth/me";
    private static final String PASSWORD_PATH = "/api/auth/me/password";

    private static final Pattern MESSAGES_PATH = Pattern.compile("/api/tickets/\\d+/messages");
    private static final String MESSAGES_GROUP = "/api/tickets/*/messages";

    private final int maxRequests;
    private final int maxMessages;
    private final long windowMs;

    /** "group|client" -> [windowStartMs, requestCount] */
    private final Map<String, long[]> windows = new HashMap<>();

    public RateLimitFilter(@Value("${app.rate-limit.max-requests:10}") int maxRequests,
                           @Value("${app.rate-limit.max-messages:30}") int maxMessages,
                           @Value("${app.rate-limit.window-seconds:60}") int windowSeconds) {
        this.maxRequests = maxRequests;
        this.maxMessages = maxMessages;
        this.windowMs = windowSeconds * 1000L;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return groupOf(request) == null;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String group = groupOf(request);
        int limit = MESSAGES_GROUP.equals(group) ? maxMessages : maxRequests;

        long retryAfter = check(group + "|" + client(request), limit);
        if (retryAfter > 0) {
            response.setHeader("Retry-After", String.valueOf(retryAfter));
            JsonErrorWriter.write(response, 429, "Too many requests. Try again later");
            return;
        }
        chain.doFilter(request, response);
    }

    /** Which counter a request belongs to, or null if it is not limited. */
    private String groupOf(HttpServletRequest request) {
        String uri = request.getRequestURI();
        if ("DELETE".equalsIgnoreCase(request.getMethod())) {
            return DELETE_ACCOUNT_PATH.equals(uri) ? "DELETE " + uri : null;
        }
        if ("PATCH".equalsIgnoreCase(request.getMethod())) {
            return PROFILE_PATH.equals(uri) || PASSWORD_PATH.equals(uri) ? "PATCH " + uri : null;
        }
        if (!"POST".equalsIgnoreCase(request.getMethod())) {
            return null;
        }
        if (LIMITED_POSTS.contains(uri)) {
            return uri;
        }
        return MESSAGES_PATH.matcher(uri).matches() ? MESSAGES_GROUP : null;
    }

    private String client(HttpServletRequest request) {
        Object caller = request.getAttribute(AuthUser.REQUEST_ATTRIBUTE);
        if (caller instanceof AuthUser user) {
            return "user:" + user.id();
        }
        return "ip:" + request.getRemoteAddr();
    }

    /** Returns 0 if the request is allowed, otherwise the seconds to wait. */
    private synchronized long check(String key, int limit) {
        long now = System.currentTimeMillis();
        if (windows.size() > 1000) {
            windows.values().removeIf(w -> now - w[0] >= windowMs);
        }
        long[] window = windows.get(key);
        if (window == null || now - window[0] >= windowMs) {
            windows.put(key, new long[]{now, 1});
            return 0;
        }
        if (window[1] < limit) {
            window[1]++;
            return 0;
        }
        return Math.max(1, (windowMs - (now - window[0]) + 999) / 1000);
    }
}
