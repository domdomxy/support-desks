package com.supportdesk.backend.pipeline;

import com.supportdesk.backend.domain.Priority;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class PriorityClassifierTest {

    private final PriorityClassifier classifier = new PriorityClassifier();

    @Test
    void criticalKeywords() {
        assertEquals(Priority.CRITICAL, classifier.classify("Actually this caused data loss across production!"));
        assertEquals(Priority.CRITICAL, classifier.classify("We were hacked last night"));
        assertEquals(Priority.CRITICAL, classifier.classify("Unauthorized access to my account"));
        assertEquals(Priority.CRITICAL, classifier.classify("Perte de données client"));
    }

    @Test
    void highKeywords() {
        assertEquals(Priority.HIGH, classifier.classify("The server is down"));
        assertEquals(Priority.HIGH, classifier.classify("Website went down this morning"));
        assertEquals(Priority.HIGH, classifier.classify("The app keeps crashing"));
        assertEquals(Priority.HIGH, classifier.classify("I was charged twice"));
        assertEquals(Priority.HIGH, classifier.classify("I can’t log in"));
        assertEquals(Priority.HIGH, classifier.classify("I'm locked out of my account"));
        assertEquals(Priority.HIGH, classifier.classify("Getting a 500 error on save"));
        assertEquals(Priority.HIGH, classifier.classify("Export doesn't work"));
        assertEquals(Priority.HIGH, classifier.classify("Ceci est urgent"));
        assertEquals(Priority.HIGH, classifier.classify("Le système ne fonctionne plus"));
    }

    @Test
    void ordinaryProblemsStayMedium() {
        assertEquals(Priority.MEDIUM, classifier.classify("Cannot export PDF report"));
        assertEquals(Priority.MEDIUM, classifier.classify("Can't scroll down on the page"));
        assertEquals(Priority.MEDIUM, classifier.classify("Memory leak in report page"));
    }

    @Test
    void lowKeywords() {
        assertEquals(Priority.LOW, classifier.classify("Change my security question"));
        assertEquals(Priority.LOW, classifier.classify("How do I change my avatar?"));
        assertEquals(Priority.LOW, classifier.classify("Nice to have: dark mode"));
        assertEquals(Priority.LOW, classifier.classify("Not urgent, just a typo"));
        assertEquals(Priority.LOW, classifier.classify("Pas urgent, faute de frappe"));
    }

    @Test
    void blankTextDefaultsToMedium() {
        assertEquals(Priority.MEDIUM, classifier.classify("  "));
        assertEquals(Priority.MEDIUM, classifier.classify(null));
    }
}
