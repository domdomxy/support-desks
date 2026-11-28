package com.supportdesk.backend.config;

import com.supportdesk.backend.domain.Category;
import com.supportdesk.backend.repository.CategoryRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Starts the list of categories with a few common ones when it is empty.
 * Runs before the demo data, which needs them. Admins can change the list afterwards.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class CategoryBootstrap implements CommandLineRunner {

    private final CategoryRepository categories;

    public CategoryBootstrap(CategoryRepository categories) {
        this.categories = categories;
    }

    @Override
    public void run(String... args) {
        if (categories.count() == 0) {
            categories.saveAll(List.of(
                    new Category("Technical"),
                    new Category("Account"),
                    new Category("Billing"),
                    new Category("Feature request"),
                    new Category("Other")));
        }
    }
}
