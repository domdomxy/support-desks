package com.supportdesk.backend.dto;

import com.supportdesk.backend.domain.QuickReply;
import com.supportdesk.backend.domain.Role;

public record QuickReplyResponse(Long id, Long categoryId, Role audience, String label, String text) {

    public static QuickReplyResponse from(QuickReply reply) {
        return new QuickReplyResponse(reply.getId(), reply.getCategory().getId(), reply.getAudience(),
                reply.getLabel(), reply.getText());
    }
}
