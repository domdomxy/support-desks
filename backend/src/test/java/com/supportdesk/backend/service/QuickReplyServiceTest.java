package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Category;
import com.supportdesk.backend.domain.QuickReply;
import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.dto.QuickReplyRequest;
import com.supportdesk.backend.exception.ConflictException;
import com.supportdesk.backend.exception.ForbiddenException;
import com.supportdesk.backend.repository.CategoryRepository;
import com.supportdesk.backend.repository.QuickReplyRepository;
import com.supportdesk.backend.security.AuthUser;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class QuickReplyServiceTest {

    private static final AuthUser ADMIN = new AuthUser(1L, Role.ADMIN);
    private static final AuthUser USER = new AuthUser(2L, Role.USER);

    @Autowired QuickReplyService service;
    @Autowired CategoryService categoryService;
    @Autowired CategoryRepository categories;
    @Autowired QuickReplyRepository replies;

    @Test
    void aRequesterOnlySeesTheirListWhileAnAdminSeesBothOrOne() {
        Category category = newCategory();
        service.create(ADMIN, category.getId(), new QuickReplyRequest(Role.ADMIN, "Ask for details", "Could you tell us more?"));
        service.create(ADMIN, category.getId(), new QuickReplyRequest(Role.USER, "Add details", "Here is more information:"));

        List<QuickReply> forUser = service.list(USER, category.getId(), Role.ADMIN); // the filter is ignored for a requester
        assertEquals(1, forUser.size());
        assertEquals(Role.USER, forUser.get(0).getAudience());

        assertEquals(2, service.list(ADMIN, category.getId(), null).size());
        List<QuickReply> forSupport = service.list(ADMIN, category.getId(), Role.ADMIN);
        assertEquals(1, forSupport.size());
        assertEquals("Ask for details", forSupport.get(0).getLabel());
    }

    @Test
    void onlyAdminsCanChangeTheLists() {
        Category category = newCategory();
        QuickReplyRequest request = new QuickReplyRequest(Role.USER, "Hello", "Hello there");
        assertThrows(ForbiddenException.class, () -> service.create(USER, category.getId(), request));

        QuickReply created = service.create(ADMIN, category.getId(), request);
        assertThrows(ForbiddenException.class, () -> service.update(USER, category.getId(), created.getId(), request));
        assertThrows(ForbiddenException.class, () -> service.delete(USER, category.getId(), created.getId()));
    }

    @Test
    void aRequesterReplyThatWouldRaiseThePriorityIsRefusedButSupportMayUseTheWords() {
        Category category = newCategory();
        String text = "This is urgent, please reply immediately.";
        assertThrows(IllegalArgumentException.class,
                () -> service.create(ADMIN, category.getId(), new QuickReplyRequest(Role.USER, "Rush", text)));
        service.create(ADMIN, category.getId(), new QuickReplyRequest(Role.ADMIN, "Rush", text));
    }

    @Test
    void twoRepliesOfOneListCannotShareALabelButTwoListsCan() {
        Category category = newCategory();
        service.create(ADMIN, category.getId(), new QuickReplyRequest(Role.ADMIN, "Thanks", "Thank you."));
        assertThrows(ConflictException.class,
                () -> service.create(ADMIN, category.getId(), new QuickReplyRequest(Role.ADMIN, "  thanks ", "Thanks again.")));
        service.create(ADMIN, category.getId(), new QuickReplyRequest(Role.USER, "Thanks", "Thank you."));
    }

    @Test
    void aListHoldsAtMostTwentyReplies() {
        Category category = newCategory();
        for (int i = 0; i < QuickReplyService.MAX_PER_LIST; i++) {
            service.create(ADMIN, category.getId(), new QuickReplyRequest(Role.ADMIN, "Reply " + i, "Text " + i));
        }
        assertThrows(ConflictException.class,
                () -> service.create(ADMIN, category.getId(), new QuickReplyRequest(Role.ADMIN, "One more", "Text")));
    }

    @Test
    void deletingACategoryDeletesItsQuickReplies() {
        Category category = newCategory();
        service.create(ADMIN, category.getId(), new QuickReplyRequest(Role.ADMIN, "Hello", "Hello there"));
        assertEquals(1, replies.findByCategoryIdOrderByIdAsc(category.getId()).size());

        categoryService.delete(ADMIN, category.getId());

        assertTrue(replies.findByCategoryIdOrderByIdAsc(category.getId()).isEmpty());
    }

    private Category newCategory() {
        return categories.save(new Category("QR " + UUID.randomUUID().toString().substring(0, 8)));
    }
}
