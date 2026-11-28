package com.supportdesk.backend.controller;

import com.supportdesk.backend.domain.Category;
import com.supportdesk.backend.dto.CategoryRequest;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.service.CategoryService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Reading is open to every signed-in person; changes are admin-only (checked in the service). */
@RestController
@RequestMapping("/api/categories")
public class CategoryController {

    private final CategoryService service;

    public CategoryController(CategoryService service) {
        this.service = service;
    }

    @GetMapping
    public List<Category> list() {
        return service.list();
    }

    @PostMapping
    public ResponseEntity<Category> create(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                           @Valid @RequestBody CategoryRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(caller, request));
    }

    @PatchMapping("/{id}")
    public Category rename(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                           @PathVariable Long id,
                           @Valid @RequestBody CategoryRequest request) {
        return service.rename(caller, id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                       @PathVariable Long id) {
        service.delete(caller, id);
        return ResponseEntity.noContent().build();
    }
}
