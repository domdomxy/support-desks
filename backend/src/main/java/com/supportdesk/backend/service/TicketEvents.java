package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Ticket;
import com.supportdesk.backend.security.AuthUser;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Pushes "this ticket changed" to the browsers that are looking at tickets, so the ticket list and the
 * ticket page update by themselves instead of waiting for the person to reload.
 *
 * Every signed-in browser holds one open Server-Sent Events stream (GET /api/events). An event only carries
 * the ticket's id: the page then asks the normal API for the new data, so the usual visibility rules still
 * decide what each person gets to see. A ticket's change goes to every admin and to the ticket's owner only.
 * Events are sent after the database transaction commits, so the page never asks for data that is not there yet.
 */
@Component
public class TicketEvents {

    /** Browsers reconnect by themselves when a stream ends, so it is fine for it to be finite. */
    private static final long STREAM_TIMEOUT_MS = 30 * 60 * 1000L;

    private record Subscriber(Long userId, boolean admin, SseEmitter emitter) {
    }

    private final Set<Subscriber> subscribers = ConcurrentHashMap.newKeySet();

    /** Opens the stream of one signed-in person. */
    public SseEmitter subscribe(AuthUser caller) {
        SseEmitter emitter = new SseEmitter(STREAM_TIMEOUT_MS);
        Subscriber subscriber = new Subscriber(caller.id(), caller.isAdmin(), emitter);
        subscribers.add(subscriber);
        emitter.onCompletion(() -> subscribers.remove(subscriber));
        emitter.onTimeout(() -> subscribers.remove(subscriber));
        emitter.onError(error -> subscribers.remove(subscriber));
        send(subscriber, SseEmitter.event().name("ready").data("ok")); // also sends the headers right away
        return emitter;
    }

    /** The ticket, or something in its conversation, just changed. */
    public void changed(Ticket ticket) {
        publish(ticket.getId(), ticket.getOwnerId());
    }

    /** Tickets disappeared or were rewritten in bulk (an account was deleted or renamed): admins reload their lists. */
    public void listChanged() {
        publish(null, null);
    }

    /** A silent comment line now and then keeps proxies and browsers from closing a quiet stream. */
    @Scheduled(fixedDelay = 25_000)
    void heartbeat() {
        for (Subscriber subscriber : subscribers) {
            send(subscriber, SseEmitter.event().comment("keepalive"));
        }
    }

    private void publish(Long ticketId, Long ownerId) {
        String payload = "{\"ticketId\":" + ticketId + "}";
        Runnable deliver = () -> {
            for (Subscriber subscriber : subscribers) {
                if (subscriber.admin() || subscriber.userId().equals(ownerId)) {
                    send(subscriber, SseEmitter.event().name("ticket").data(payload));
                }
            }
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    deliver.run();
                }
            });
        } else {
            deliver.run();
        }
    }

    private void send(Subscriber subscriber, SseEmitter.SseEventBuilder event) {
        try {
            subscriber.emitter().send(event);
        } catch (IOException | IllegalStateException gone) {
            subscribers.remove(subscriber); // the browser went away
        }
    }
}
