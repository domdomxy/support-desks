package com.supportdesk.backend.middleware;

import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.MDC;

import java.io.IOException;
import java.time.Instant;

/** Writes the same error shape as GlobalExceptionHandler, for filters (which run before controllers). */
final class JsonErrorWriter {

    private JsonErrorWriter() {
    }

    /** {@code message} must be a plain constant: it is not JSON-escaped. */
    static void write(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        String body = "{\"timestamp\":\"" + Instant.now() + "\","
                + "\"status\":" + status + ","
                + "\"message\":\"" + message + "\","
                + "\"correlationId\":\"" + MDC.get("correlationId") + "\"}";
        response.getWriter().write(body);
    }
}
