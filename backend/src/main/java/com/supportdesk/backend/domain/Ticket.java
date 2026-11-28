package com.supportdesk.backend.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "tickets")
public class Ticket {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(nullable = false, length = 2000)
    private String description;

    /** Id of the user who created the ticket. Users only ever see tickets they own. */
    @Column(nullable = false)
    private Long ownerId;

    @Column(nullable = false, length = 100)
    private String requesterName;

    @Column(nullable = false, length = 150)
    private String requesterEmail;

    /** Null when the category was deleted by an admin ("uncategorized"). */
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "category_id")
    private Category category;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Priority priority;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status;

    /** The owner moved the ticket to their archive. Only hides it from the owner's default list. */
    @Column(nullable = false)
    private boolean archivedByOwner;

    /** An admin moved the ticket to the admins' archive. Hides it from the admins' default list only. */
    @Column(nullable = false)
    private boolean archivedByAdmin;

    /** The owner deleted the ticket from their side. Admins keep it for their records. */
    @Column(nullable = false)
    private boolean deletedByOwner;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    /** Last message or status/priority change; nullable so existing H2 rows migrate cleanly. */
    private Instant lastActivityAt;

    /** Set once an unreviewed NEW ticket is escalated so admins are not alerted repeatedly. */
    private Instant escalatedAt;

    /** True when the ticket is waiting for an admin reply (new ticket or requester replied last). */
    private Boolean awaitingAdminReply;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
        if (this.lastActivityAt == null) {
            this.lastActivityAt = now;
        }
        if (this.awaitingAdminReply == null) {
            this.awaitingAdminReply = this.status == null || this.status == Status.NEW;
        }
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() { return id; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public Long getOwnerId() { return ownerId; }
    public void setOwnerId(Long ownerId) { this.ownerId = ownerId; }

    public String getRequesterName() { return requesterName; }
    public void setRequesterName(String requesterName) { this.requesterName = requesterName; }

    public String getRequesterEmail() { return requesterEmail; }
    public void setRequesterEmail(String requesterEmail) { this.requesterEmail = requesterEmail; }

    public Category getCategory() { return category; }
    public void setCategory(Category category) { this.category = category; }

    public Priority getPriority() { return priority; }
    public void setPriority(Priority priority) { this.priority = priority; }

    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }

    public boolean isArchivedByOwner() { return archivedByOwner; }
    public void setArchivedByOwner(boolean archivedByOwner) { this.archivedByOwner = archivedByOwner; }

    public boolean isArchivedByAdmin() { return archivedByAdmin; }
    public void setArchivedByAdmin(boolean archivedByAdmin) { this.archivedByAdmin = archivedByAdmin; }

    public boolean isDeletedByOwner() { return deletedByOwner; }
    public void setDeletedByOwner(boolean deletedByOwner) { this.deletedByOwner = deletedByOwner; }

    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }

    public Instant getLastActivityAt() {
        return lastActivityAt != null ? lastActivityAt : (updatedAt != null ? updatedAt : createdAt);
    }

    public void setLastActivityAt(Instant lastActivityAt) { this.lastActivityAt = lastActivityAt; }

    public Instant getEscalatedAt() { return escalatedAt; }
    public void setEscalatedAt(Instant escalatedAt) { this.escalatedAt = escalatedAt; }

    public boolean isAwaitingAdminReply() {
        return awaitingAdminReply != null ? awaitingAdminReply : (status == Status.NEW);
    }

    public void setAwaitingAdminReply(Boolean awaitingAdminReply) { this.awaitingAdminReply = awaitingAdminReply; }

    public void touch(Instant at) {
        this.lastActivityAt = at;
    }
}
