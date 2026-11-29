package com.supportdesk.backend.controller;

import com.supportdesk.backend.domain.Role;
import com.supportdesk.backend.dto.QuickReplyRequest;
import com.supportdesk.backend.dto.QuickReplyResponse;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.service.QuickReplyService;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Reading is open to every signed-in person (each gets their own side's list); changes are admin-only. */
@RestController
@RequestMapping("/api/categories/{categoryId}/quick-replies")
public class QuickReplyController {

    private final QuickReplyService service;

    public QuickReplyController(QuickReplyService service) {
        this.service = service;
    }

    @GetMapping
    public List<QuickReplyResponse> list(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                         @PathVariable Long categoryId,
                                         @RequestParam(required = false) Role audience) {
        return service.list(caller, categoryId, audience).stream().map(QuickReplyResponse::from).toList();
    }

    @PostMapping
    public ResponseEntity<QuickReplyResponse> create(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                                     @PathVariable Long categoryId,
                                                     @Valid @RequestBody QuickReplyRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(QuickReplyResponse.from(service.create(caller, categoryId, request)));
    }

    @PatchMapping("/{id}")
    public QuickReplyResponse update(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                     @PathVariable Long categoryId,
                                     @PathVariable Long id,
                                     @Valid @RequestBody QuickReplyRequest request) {
        return QuickReplyResponse.from(service.update(caller, categoryId, id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                       @PathVariable Long categoryId,
                                       @PathVariable Long id) {
        service.delete(caller, categoryId, id);
        return ResponseEntity.noContent().build();
    }
}
