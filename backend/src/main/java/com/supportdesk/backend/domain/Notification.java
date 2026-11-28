package com.supportdesk.backend.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

import java.time.Instant;

/** Something that happened on a ticket that one particular person should know about. */
@Entity
@Table(name = "notifications")
public class Notification {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** The only person who can see this notification. */
    @Column(nullable = false)
    private Long recipientId;

    @Column(nullable = false)
    private Long ticketId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private NotificationType type;

    /** The sentence shown to the person. Written when the event happens. */
    @Column(nullable = false, length = 300)
    private String message;

    /** True once the recipient has opened or dismissed it. */
    @Column(name = "is_seen", nullable = false)
    private boolean seen;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected Notification() {
        // required by JPA
    }

    public Notification(Long recipientId, Long ticketId, NotificationType type, String message) {
        this.recipientId = recipientId;
        this.ticketId = ticketId;
        this.type = type;
        this.message = message;
    }

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public Long getRecipientId() { return recipientId; }
    public Long getTicketId() { return ticketId; }
    public NotificationType getType() { return type; }
    public String getMessage() { return message; }

    public boolean isSeen() { return seen; }
    public void setSeen(boolean seen) { this.seen = seen; }

    public Instant getCreatedAt() { return createdAt; }
}
