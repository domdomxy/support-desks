package com.supportdesk.backend.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

/**
 * Remembers who is looking at which ticket conversation right now (in memory).
 *
 * Every open conversation (the full ticket page or a chat dock) asks the API for new messages every
 * few seconds, and each of those requests counts as "this person is here". Someone who has not asked
 * for a while is considered gone, so a new message then sends them a notification instead.
 */
@Component
public class PresenceTracker {

    /** A little more than twice the 5 second polling interval of the Angular app. */
    static final long PRESENT_FOR_MS = 12_000;

    private final Map<String, Long> lastSeen = new ConcurrentHashMap<>();
    private final LongSupplier clock;

    @Autowired
    public PresenceTracker() {
        this(System::currentTimeMillis);
    }

    PresenceTracker(LongSupplier clock) {
        this.clock = clock;
    }

    public void viewing(Long userId, Long ticketId) {
        long now = clock.getAsLong();
        lastSeen.put(key(userId, ticketId), now);
        if (lastSeen.size() > 1000) {
            lastSeen.values().removeIf(seenAt -> now - seenAt >= PRESENT_FOR_MS);
        }
    }

    public boolean isViewing(Long userId, Long ticketId) {
        Long seenAt = lastSeen.get(key(userId, ticketId));
        return seenAt != null && clock.getAsLong() - seenAt < PRESENT_FOR_MS;
    }

    private static String key(Long userId, Long ticketId) {
        return userId + ":" + ticketId;
    }
}
