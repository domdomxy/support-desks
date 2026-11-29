package com.supportdesk.backend.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * A ready-to-send message for the conversation of a ticket in one category.
 * {@code audience} says who is offered it: ADMIN for support, USER for the requester.
 * Picking one only puts its text in the message box; the person still reads, edits and sends it.
 */
@Entity
@Table(name = "quick_replies")
public class QuickReply {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Role audience;

    /** Short name shown in the list. */
    @Column(nullable = false, length = 60)
    private String label;

    @Column(nullable = false, length = 2000)
    private String text;

    protected QuickReply() {
        // required by JPA
    }

    public QuickReply(Category category, Role audience, String label, String text) {
        this.category = category;
        this.audience = audience;
        this.label = label;
        this.text = text;
    }

    public Long getId() { return id; }

    public Category getCategory() { return category; }

    public Role getAudience() { return audience; }
    public void setAudience(Role audience) { this.audience = audience; }

    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }

    public String getText() { return text; }
    public void setText(String text) { this.text = text; }
}
