package com.supportdesk.backend.middleware;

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

/**
 * Middleware #3: limits ticket creation per client (fixed window, in memory).
 * Over the limit -> 429 with a Retry-After header. Only POST /api/tickets is limited.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 30)
public class RateLimitFilter extends OncePerRequestFilter {

    private final int maxRequests;
    private final long windowMs;

    /** client -> [windowStartMs, requestCount] */
    private final Map<String, long[]> windows = new HashMap<>();

    public RateLimitFilter(@Value("${app.rate-limit.max-requests:10}") int maxRequests,
                           @Value("${app.rate-limit.window-seconds:60}") int windowSeconds) {
        this.maxRequests = maxRequests;
        this.windowMs = windowSeconds * 1000L;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !("POST".equalsIgnoreCase(request.getMethod())
                && request.getRequestURI().equals("/api/tickets"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        long retryAfter = check(request.getRemoteAddr());
        if (retryAfter > 0) {
            response.setHeader("Retry-After", String.valueOf(retryAfter));
            JsonErrorWriter.write(response, 429, "Too many tickets created. Try again later");
            return;
        }
        chain.doFilter(request, response);
    }

    /** Returns 0 if the request is allowed, otherwise the seconds to wait. */
    private synchronized long check(String client) {
        long now = System.currentTimeMillis();
        long[] window = windows.get(client);
        if (window == null || now - window[0] >= windowMs) {
            windows.put(client, new long[]{now, 1});
            return 0;
        }
        if (window[1] < maxRequests) {
            window[1]++;
            return 0;
        }
        return Math.max(1, (windowMs - (now - window[0]) + 999) / 1000);
    }
}
