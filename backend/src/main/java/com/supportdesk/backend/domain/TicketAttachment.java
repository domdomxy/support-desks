package com.supportdesk.backend.domain;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * File attached to a ticket message. Binary content is stored in the database
 * and excluded from JSON list/message responses; clients fetch it via the download endpoint.
 */
@Entity
@Table(name = "ticket_attachments")
public class TicketAttachment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long ticketId;

    @Column(nullable = false)
    private Long messageId;

    @Column(nullable = false, length = 255)
    private String originalFilename;

    @Column(nullable = false, length = 120)
    private String contentType;

    @Column(nullable = false)
    private long sizeBytes;

    @Lob
    @Column(nullable = false)
    @JsonIgnore
    private byte[] data;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected TicketAttachment() {
        // required by JPA
    }

    public TicketAttachment(Long ticketId, Long messageId, String originalFilename, String contentType, byte[] data) {
        this.ticketId = ticketId;
        this.messageId = messageId;
        this.originalFilename = originalFilename;
        this.contentType = contentType;
        this.sizeBytes = data.length;
        this.data = data;
    }

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public Long getTicketId() { return ticketId; }
    public Long getMessageId() { return messageId; }
    public String getOriginalFilename() { return originalFilename; }
    public String getContentType() { return contentType; }
    public long getSizeBytes() { return sizeBytes; }
    public byte[] getData() { return data; }
    public Instant getCreatedAt() { return createdAt; }
}
