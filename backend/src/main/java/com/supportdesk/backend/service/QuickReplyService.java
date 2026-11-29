package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Category;
import com.supportdesk.backend.domain.Priority;
import com.supportdesk.backend.domain.QuickReply;
import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.dto.QuickReplyRequest;
import com.supportdesk.backend.exception.ConflictException;
import com.supportdesk.backend.exception.ForbiddenException;
import com.supportdesk.backend.exception.NotFoundException;
import com.supportdesk.backend.pipeline.PriorityClassifier;
import com.supportdesk.backend.repository.QuickReplyRepository;
import com.supportdesk.backend.security.AuthUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * The ready-to-send messages of each category, one list for support (ADMIN) and one for requesters (USER).
 * Everybody signed in can read the list meant for their side; only admins can read both and change them.
 */
@Service
public class QuickReplyService {

    /** More than this in one list stops being quick to pick from. */
    public static final int MAX_PER_LIST = 20;

    private final QuickReplyRepository replies;
    private final CategoryService categories;
    private final PriorityClassifier priorityClassifier;

    public QuickReplyService(QuickReplyRepository replies, CategoryService categories,
                             PriorityClassifier priorityClassifier) {
        this.replies = replies;
        this.categories = categories;
        this.priorityClassifier = priorityClassifier;
    }

    /**
     * A requester always gets the USER list. An admin gets both lists, or one when {@code audience} is given
     * (the chat asks for ADMIN; the management page asks for both).
     */
    @Transactional(readOnly = true)
    public List<QuickReply> list(AuthUser caller, Long categoryId, Role audience) {
        categories.get(categoryId); // 404 when the category does not exist
        if (!caller.isAdmin()) {
            return replies.findByCategoryIdAndAudienceOrderByIdAsc(categoryId, Role.USER);
        }
        return audience == null
                ? replies.findByCategoryIdOrderByIdAsc(categoryId)
                : replies.findByCategoryIdAndAudienceOrderByIdAsc(categoryId, audience);
    }

    @Transactional
    public QuickReply create(AuthUser caller, Long categoryId, QuickReplyRequest request) {
        requireAdmin(caller);
        Category category = categories.get(categoryId);
        String label = cleanLabel(request.label());
        String text = cleanText(request.text());
        checkAudienceRules(request.audience(), text);
        checkRoomAndUniqueness(categoryId, request.audience(), label, null);
        return replies.save(new QuickReply(category, request.audience(), label, text));
    }

    @Transactional
    public QuickReply update(AuthUser caller, Long categoryId, Long id, QuickReplyRequest request) {
        requireAdmin(caller);
        QuickReply reply = get(categoryId, id);
        String label = cleanLabel(request.label());
        String text = cleanText(request.text());
        checkAudienceRules(request.audience(), text);
        checkRoomAndUniqueness(categoryId, request.audience(), label, reply);
        reply.setAudience(request.audience());
        reply.setLabel(label);
        reply.setText(text);
        return replies.save(reply);
    }

    @Transactional
    public void delete(AuthUser caller, Long categoryId, Long id) {
        requireAdmin(caller);
        replies.delete(get(categoryId, id));
    }

    private QuickReply get(Long categoryId, Long id) {
        return replies.findById(id)
                .filter(reply -> reply.getCategory().getId().equals(categoryId))
                .orElseThrow(() -> new NotFoundException("Quick reply " + id + " not found"));
    }

    /**
     * What a requester sends is read for words that raise the ticket's priority (see PriorityClassifier).
     * A ready-made reply with such a word would raise it every time it is used, so it is refused.
     */
    private void checkAudienceRules(Role audience, String text) {
        if (audience != Role.USER) return;
        Priority detected = priorityClassifier.classify(text);
        if (detected.ordinal() > Priority.MEDIUM.ordinal()) {
            throw new IllegalArgumentException(
                    "This reply contains wording that would raise a ticket's priority when a user sends it "
                            + "(for example \"urgent\", \"payment\", \"crash\" or \"not working\"). Please rephrase it.");
        }
    }

    private void checkRoomAndUniqueness(Long categoryId, Role audience, String label, QuickReply editing) {
        replies.findByCategoryIdAndAudienceAndLabelIgnoreCase(categoryId, audience, label)
                .filter(other -> editing == null || !other.getId().equals(editing.getId()))
                .ifPresent(other -> {
                    throw new ConflictException("There is already a reply called \"" + label + "\" in this list");
                });
        boolean staysInSameList = editing != null && editing.getAudience() == audience;
        if (!staysInSameList && replies.countByCategoryIdAndAudience(categoryId, audience) >= MAX_PER_LIST) {
            throw new ConflictException("A list can hold up to " + MAX_PER_LIST + " quick replies");
        }
    }

    private static void requireAdmin(AuthUser caller) {
        if (!caller.isAdmin()) {
            throw new ForbiddenException("Only admins can manage quick replies");
        }
    }

    private static String cleanLabel(String label) {
        return label.trim().replaceAll("\\s+", " ");
    }

    /** Keeps the line breaks the admin wrote, only trims the ends. */
    private static String cleanText(String text) {
        return text.strip();
    }
}
