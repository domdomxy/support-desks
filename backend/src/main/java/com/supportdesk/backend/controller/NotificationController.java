package com.supportdesk.backend.controller;

import com.supportdesk.backend.domain.Notification;
import com.supportdesk.backend.dto.NotificationsResponse;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.service.NotificationService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Every call is about the caller's own notifications: the caller comes from the login token. */
@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService service;

    public NotificationController(NotificationService service) {
        this.service = service;
    }

    @GetMapping
    public NotificationsResponse list(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller) {
        return service.listFor(caller);
    }

    @PatchMapping("/{id}/seen")
    public Notification markSeen(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                 @PathVariable Long id) {
        return service.markSeen(caller, id);
    }

    @PostMapping("/seen-all")
    public ResponseEntity<Void> markAllSeen(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller) {
        service.markAllSeen(caller);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> dismiss(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                        @PathVariable Long id) {
        service.dismiss(caller, id);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping
    public ResponseEntity<Void> clearAll(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller) {
        service.clearAll(caller);
        return ResponseEntity.noContent().build();
    }
}
