package com.supportdesk.backend.pipeline;

import com.supportdesk.backend.domain.Status;
import com.supportdesk.backend.exception.InvalidTransitionException;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/** The only place that knows which status changes are legal. */
@Component
public class StatusWorkflow {

    private static final Map<Status, List<Status>> TRANSITIONS = Map.of(
            Status.NEW, List.of(Status.IN_PROGRESS, Status.CLOSED),
            Status.IN_PROGRESS, List.of(Status.RESOLVED, Status.NEW),
            Status.RESOLVED, List.of(Status.CLOSED, Status.IN_PROGRESS),
            Status.CLOSED, List.of()
    );

    public List<Status> allowedFrom(Status current) {
        return TRANSITIONS.get(current);
    }

    public void validate(Status from, Status to) {
        if (!allowedFrom(from).contains(to)) {
            throw new InvalidTransitionException(from, to);
        }
    }
}
