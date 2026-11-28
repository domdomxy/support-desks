package com.supportdesk.backend.exception;

/** Signed in, but this role may not do this (HTTP 403). */
public class ForbiddenException extends RuntimeException {
    public ForbiddenException(String message) {
        super(message);
    }
}
