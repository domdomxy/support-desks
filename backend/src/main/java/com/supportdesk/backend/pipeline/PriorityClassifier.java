package com.supportdesk.backend.pipeline;

import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Ticket;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.regex.Pattern;

/**
 * Step 2: decides the priority from keywords in the title and description.
 * Rules are checked from most to least severe; the first match wins.
 */
@Component
@Order(2)
public class PriorityClassifier implements TicketProcessor {

    private record Rule(Priority priority, Pattern pattern) {
    }

    private static final List<Rule> RULES = List.of(
            new Rule(Priority.CRITICAL, words("data loss|security|breach|hacked|ransomware|production down")),
            new Rule(Priority.HIGH, words("urgent|down|outage|crash|crashes|crashed|payment|cannot log ?in|can't log ?in|error 500|not working")),
            new Rule(Priority.LOW, words("question|how to|feature request|suggestion|typo|cosmetic"))
    );

    @Override
    public void process(Ticket ticket) {
        ticket.setPriority(classify(ticket.getTitle() + " " + ticket.getDescription()));
    }

    public Priority classify(String text) {
        if (text == null || text.isBlank()) {
            return Priority.MEDIUM;
        }
        for (Rule rule : RULES) {
            if (rule.pattern().matcher(text).find()) {
                return rule.priority();
            }
        }
        return Priority.MEDIUM;
    }

    private static Pattern words(String alternatives) {
        return Pattern.compile("\\b(" + alternatives + ")\\b", Pattern.CASE_INSENSITIVE);
    }
}
