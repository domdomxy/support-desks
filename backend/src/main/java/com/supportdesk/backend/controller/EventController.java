package com.supportdesk.backend.controller;

import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.service.TicketEvents;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** The live stream of ticket changes. Like every /api call it needs the Bearer token. */
@RestController
@RequestMapping("/api/events")
public class EventController {

    private final TicketEvents events;

    public EventController(TicketEvents events) {
        this.events = events;
    }

    @GetMapping(produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public ResponseEntity<SseEmitter> stream(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noCache())
                .header("X-Accel-Buffering", "no")
                .body(events.subscribe(caller));
    }
}
