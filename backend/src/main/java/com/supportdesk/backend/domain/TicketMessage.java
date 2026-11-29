package com.supportdesk.backend.domain;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import org.hibernate.annotations.ColumnDefault;

import java.time.Instant;
import java.util.List;

/**
 * One message in the conversation between a ticket's owner and an admin.
 * An automated message is written by the system itself (when a ticket is created or closed): it has no real
 * author, so its author fields hold fixed values that no account can have, and {@code automated} is true.
 */
@Entity
@Table(name = "ticket_messages")
public class TicketMessage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long ticketId;

    @Column(nullable = false)
    private Long authorId;

    /** Copied at write time, so the thread can be shown without extra lookups. */
    @Column(nullable = false, length = 100)
    private String authorName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role authorRole;

    @Column(nullable = false, length = 2000)
    private String body;

    /** True for messages the system wrote. The default keeps the rows from before this column existed valid. */
    @ColumnDefault("false")
    @Column(nullable = false)
    private boolean automated;

    /**
     * True for the message that carries the files sent with the ticket itself (written in the same request that
     * created the ticket), false for any message written later. Null on rows from before this column existed:
     * for those the ticket's files are recognised by their timing instead (see TicketService).
     */
    @Column
    @JsonIgnore
    private Boolean sentWithTicket;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Transient
    private List<TicketAttachment> attachments = List.of();

    /** Real account ids start at 1, so this never belongs to anyone. */
    private static final long SYSTEM_AUTHOR_ID = 0L;
    private static final String SYSTEM_AUTHOR_NAME = "Support desk";

    protected TicketMessage() {
        // required by JPA
    }

    public TicketMessage(Long ticketId, User author, String body) {
        this.ticketId = ticketId;
        this.authorId = author.getId();
        this.authorName = author.getName();
        this.authorRole = author.getRole();
        this.body = body;
    }

    /** A message from the system, shown to everyone in the conversation as automated. */
    public static TicketMessage automated(Long ticketId, String body) {
        TicketMessage message = new TicketMessage();
        message.ticketId = ticketId;
        message.authorId = SYSTEM_AUTHOR_ID;
        message.authorName = SYSTEM_AUTHOR_NAME;
        message.authorRole = Role.ADMIN; // it speaks for support
        message.body = body;
        message.automated = true;
        return message;
    }

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public Long getTicketId() { return ticketId; }
    public Long getAuthorId() { return authorId; }
    public String getAuthorName() { return authorName; }
    public Role getAuthorRole() { return authorRole; }
    public String getBody() { return body; }
    public boolean isAutomated() { return automated; }
    public Instant getCreatedAt() { return createdAt; }
    @JsonIgnore
    public Boolean getSentWithTicket() { return sentWithTicket; }
    public void setSentWithTicket(Boolean sentWithTicket) { this.sentWithTicket = sentWithTicket; }
    public List<TicketAttachment> getAttachments() { return attachments; }
    public void setAttachments(List<TicketAttachment> attachments) {
        this.attachments = attachments == null ? List.of() : List.copyOf(attachments);
    }
}
