package com.supportdesk.backend.exception;

import com.supportdesk.backend.domain.Status;

public class InvalidTransitionException extends RuntimeException {
    public InvalidTransitionException(Status from, Status to) {
        super("Cannot move a ticket from " + from + " to " + to);
    }
}
