package com.supportdesk.backend.controller;

import com.supportdesk.backend.dto.AuthResponse;
import com.supportdesk.backend.dto.DeleteAccountRequest;
import com.supportdesk.backend.dto.LoginRequest;
import com.supportdesk.backend.dto.RegisterRequest;
import com.supportdesk.backend.dto.UpdateProfileRequest;
import com.supportdesk.backend.dto.UserResponse;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.service.AccountService;
import com.supportdesk.backend.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService service;
    private final AccountService accounts;

    public AuthController(AuthService service, AccountService accounts) {
        this.service = service;
        this.accounts = accounts;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.register(request));
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return service.login(request);
    }

    @GetMapping("/me")
    public UserResponse me(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller) {
        return service.me(caller);
    }

    /** Edits the caller's own name and e-mail (normal users only). */
    @PatchMapping("/me")
    public UserResponse updateMe(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                 @Valid @RequestBody UpdateProfileRequest request) {
        return accounts.updateProfile(caller, request);
    }

    /** Deletes the caller's own account together with all of their tickets. Needs the password. */
    @DeleteMapping("/me")
    public ResponseEntity<Void> deleteMe(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                         @Valid @RequestBody DeleteAccountRequest request) {
        accounts.deleteAccount(caller, request.password());
        return ResponseEntity.noContent().build();
    }
}
