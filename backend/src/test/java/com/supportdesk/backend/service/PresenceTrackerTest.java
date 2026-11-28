package com.supportdesk.backend.service;

import org.junit.jupiter.api.Test;

import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PresenceTrackerTest {

    private final AtomicLong now = new AtomicLong(1_000_000);
    private final PresenceTracker presence = new PresenceTracker(now::get);

    @Test
    void nobodyIsPresentUntilTheyAskForTheConversation() {
        assertFalse(presence.isViewing(5L, 7L));
    }

    @Test
    void someoneWhoJustAskedIsPresentOnThatTicketOnly() {
        presence.viewing(5L, 7L);

        assertTrue(presence.isViewing(5L, 7L));
        assertFalse(presence.isViewing(5L, 8L));
        assertFalse(presence.isViewing(6L, 7L));
    }

    @Test
    void presenceFadesWhenTheyStopAsking() {
        presence.viewing(5L, 7L);

        now.addAndGet(PresenceTracker.PRESENT_FOR_MS - 1);
        assertTrue(presence.isViewing(5L, 7L));

        now.addAndGet(1);
        assertFalse(presence.isViewing(5L, 7L));
    }

    @Test
    void askingAgainKeepsThemPresent() {
        presence.viewing(5L, 7L);
        now.addAndGet(PresenceTracker.PRESENT_FOR_MS - 1);
        presence.viewing(5L, 7L);
        now.addAndGet(PresenceTracker.PRESENT_FOR_MS - 1);

        assertTrue(presence.isViewing(5L, 7L));
    }
}
