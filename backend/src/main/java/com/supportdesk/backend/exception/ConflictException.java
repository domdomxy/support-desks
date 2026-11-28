package com.supportdesk.backend.exception;

/** The request clashes with existing data, e.g. an e-mail already in use (HTTP 409). */
public class ConflictException extends RuntimeException {
    public ConflictException(String message) {
        super(message);
    }
}
