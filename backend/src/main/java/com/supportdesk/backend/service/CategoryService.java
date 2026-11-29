package com.supportdesk.backend.service;

import com.supportdesk.backend.domain.Category;
import com.supportdesk.backend.dto.CategoryRequest;
import com.supportdesk.backend.exception.ConflictException;
import com.supportdesk.backend.exception.ForbiddenException;
import com.supportdesk.backend.exception.NotFoundException;
import com.supportdesk.backend.repository.CategoryRepository;
import com.supportdesk.backend.repository.QuickReplyRepository;
import com.supportdesk.backend.repository.TicketRepository;
import com.supportdesk.backend.security.AuthUser;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Everybody signed in can read the categories (the ticket form and the filter need them);
 * only admins can add, rename or delete them.
 * Deleting a category keeps its tickets: they simply become "uncategorized". Its quick replies are deleted with it.
 */
@Service
public class CategoryService {

    private final CategoryRepository categories;
    private final TicketRepository tickets;
    private final QuickReplyRepository quickReplies;

    public CategoryService(CategoryRepository categories, TicketRepository tickets, QuickReplyRepository quickReplies) {
        this.categories = categories;
        this.tickets = tickets;
        this.quickReplies = quickReplies;
    }

    @Transactional(readOnly = true)
    public List<Category> list() {
        return categories.findAll(Sort.by(Sort.Direction.ASC, "name"));
    }

    @Transactional(readOnly = true)
    public Category get(Long id) {
        return categories.findById(id)
                .orElseThrow(() -> new NotFoundException("Category " + id + " not found"));
    }

    @Transactional
    public Category create(AuthUser caller, CategoryRequest request) {
        requireAdmin(caller);
        String name = clean(request.name());
        if (categories.findByNameIgnoreCase(name).isPresent()) {
            throw new ConflictException("The category \"" + name + "\" already exists");
        }
        return categories.save(new Category(name));
    }

    @Transactional
    public Category rename(AuthUser caller, Long id, CategoryRequest request) {
        requireAdmin(caller);
        Category category = get(id);
        String name = clean(request.name());
        categories.findByNameIgnoreCase(name)
                .filter(other -> !other.getId().equals(id))
                .ifPresent(other -> {
                    throw new ConflictException("The category \"" + name + "\" already exists");
                });
        category.setName(name);
        return categories.save(category);
    }

    @Transactional
    public void delete(AuthUser caller, Long id) {
        requireAdmin(caller);
        Category category = get(id);
        tickets.clearCategory(id);
        quickReplies.deleteByCategory(id);
        categories.delete(category);
    }

    private static void requireAdmin(AuthUser caller) {
        if (!caller.isAdmin()) {
            throw new ForbiddenException("Only admins can manage categories");
        }
    }

    private static String clean(String name) {
        return name.trim().replaceAll("\\s+", " ");
    }
}
