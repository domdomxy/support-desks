package com.supportdesk.backend.exception;

/** Not signed in, or wrong credentials (HTTP 401). */
public class UnauthorizedException extends RuntimeException {
    public UnauthorizedException(String message) {
        super(message);
    }
}
