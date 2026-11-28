package com.supportdesk.backend.dto;

import com.supportdesk.backend.domain.Notification;

import java.util.List;

/** The caller's latest notifications, plus how many of all of theirs are still unseen. */
public record NotificationsResponse(long unreadCount, List<Notification> items) {
}
