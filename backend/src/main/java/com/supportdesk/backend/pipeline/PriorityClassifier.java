package com.supportdesk.backend.pipeline;

import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.Ticket;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.text.Normalizer;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Step 2: decides the priority from keywords in the title and description (English and French).
 * Rules are checked from most to least severe; the first match wins.
 * Keywords are phrases rather than single loose words (e.g. "server is down", not "down") so that
 * "scroll down" or "security question" do not escalate a ticket by accident, and explicit
 * de-escalations such as "not urgent" are honoured instead of being read as "urgent".
 */
@Component
@Order(2)
public class PriorityClassifier implements TicketProcessor {

    private record Rule(Priority priority, Pattern pattern) {
    }

    /** "not urgent", "isn't critical", "pas urgent"... become a plain low-priority hint. */
    private static final Pattern NEGATED_URGENCY = words(
            "(not|isn't|is not|no|never|pas|non)\\s+(very\\s+|that\\s+|too\\s+|vraiment\\s+)?"
                    + "(urgent|urgently|urgente|asap|critical|an emergency|emergency|a priority|prioritaire)");

    private static final String NEGATED_HINT = " no rush ";

    private static final List<Rule> RULES = List.of(
            new Rule(Priority.CRITICAL, words(String.join("|",
                    // data loss
                    "data\\s+loss", "(lost|deleted|wiped)\\s+(all\\s+)?(my\\s+|our\\s+|the\\s+)?data",
                    "data\\s+(was|has\\s+been|got)\\s+(lost|deleted|wiped)", "perte\\s+de\\s+donn[ée]es",
                    // security incidents
                    "security\\s+(breach|incident|issue|vulnerability|hole|alert)", "data\\s+(breach|leak)",
                    "breach(ed)?", "hack(ed|er|ing)", "compromised", "unauthori[sz]ed\\s+(access|login|transaction|charge)",
                    "ransomware", "malware", "stolen", "identity\\s+theft", "phishing\\s+attack",
                    "fuite\\s+de\\s+donn[ée]es", "piratage", "pirat[ée]e?", "faille\\s+de\\s+s[ée]curit[ée]",
                    // everything is down
                    "production\\s+(is\\s+|was\\s+)?(down|offline)", "prod\\s+(is\\s+)?down",
                    "(all|every)\\s+(users?|customers?)\\s+(are\\s+)?(affected|locked\\s+out|unable)",
                    "production\\s+en\\s+panne"))),
            new Rule(Priority.HIGH, words(String.join("|",
                    // urgency
                    "urgent(ly|e)?", "asap", "emergency", "immediately", "blockers?", "show\\s*stopper",
                    // outages and server errors
                    "outage", "(is|are|was|were|went|goes|gone|still|keeps\\s+going)\\s+down",
                    "(site|server|website|app|system|service|platform|portal|api|database)\\s+down",
                    "error\\s+5\\d\\d", "5\\d\\d\\s+(server\\s+)?error", "http\\s+5\\d\\d",
                    "internal\\s+server\\s+error", "bad\\s+gateway", "service\\s+unavailable", "timed\\s+out",
                    "erreur\\s+5\\d\\d", "en\\s+panne", "panne",
                    // crashes
                    "crash(es|ed|ing)?", "keeps\\s+crashing", "plantage", "plante",
                    // money
                    "payments?", "paiement", "(charged|billed)\\s+(me\\s+)?(twice|two\\s+times)", "double[- ]charged",
                    "overcharged", "billing\\s+error",
                    // access
                    "(cannot|can't|can\\s+not|couldn't|could\\s+not|unable\\s+to)\\s+(log\\s?in|sign\\s?in|access\\s+(my|the|our)\\s+account)",
                    "locked\\s+out", "account\\s+(is\\s+|has\\s+been\\s+)?(locked|suspended|disabled|blocked)",
                    "log\\s?in\\s+(fails|failed|failing|error|problem)",
                    "impossible\\s+de\\s+(se\\s+)?connecter", "(ne\\s+)?(peux|arrive)\\s+pas\\s+(me|à\\s+me)\\s+connecter",
                    // broken functionality
                    "not\\s+working", "(isn't|is\\s+not|aren't|are\\s+not)\\s+working", "(doesn't|does\\s+not|don't|do\\s+not)\\s+work",
                    "stopped\\s+working", "no\\s+longer\\s+works?", "(won't|will\\s+not)\\s+(load|start|open)",
                    "ne\\s+(fonctionne|marche)\\s+(plus|pas)"))),
            new Rule(Priority.LOW, words(String.join("|",
                    "questions?", "how\\s+to", "how\\s+(do|can|would|should)\\s+i", "where\\s+(do|can)\\s+i",
                    "is\\s+it\\s+possible", "just\\s+wondering", "curious", "comment\\s+(faire|puis-je)",
                    "feature\\s+(request|suggestion)", "suggest(ion)?s?", "enhancement", "improvement",
                    "feedback", "nice\\s+to\\s+have", "would\\s+be\\s+nice", "am[ée]lioration",
                    "typo", "spelling", "faute\\s+de\\s+frappe", "cosmetic", "esth[ée]tique", "minor",
                    "documentation", "no\\s+rush", "low\\s+priority", "whenever\\s+you\\s+can",
                    "when\\s+you\\s+have\\s+time", "in\\s+no\\s+hurry")))
    );

    @Override
    public void process(Ticket ticket) {
        ticket.setPriority(classify(ticket.getTitle() + " " + ticket.getDescription()));
    }

    public Priority classify(String text) {
        if (text == null || text.isBlank()) {
            return Priority.MEDIUM;
        }
        String normalized = normalize(text);
        for (Rule rule : RULES) {
            if (rule.pattern().matcher(normalized).find()) {
                return rule.priority();
            }
        }
        return Priority.MEDIUM;
    }

    /** Composes accents, straightens curly apostrophes and turns negated urgency into a low-priority hint. */
    private static String normalize(String text) {
        String composed = Normalizer.normalize(text, Normalizer.Form.NFC)
                .replace('\u2019', '\'')
                .replace('\u2018', '\'');
        return NEGATED_URGENCY.matcher(composed).replaceAll(NEGATED_HINT);
    }

    private static Pattern words(String alternatives) {
        return Pattern.compile("(?<![\\p{L}\\p{N}])(" + alternatives + ")(?![\\p{L}\\p{N}])",
                Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    }
}
