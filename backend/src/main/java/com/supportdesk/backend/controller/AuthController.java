package com.supportdesk.backend.controller;

import com.supportdesk.backend.dto.AuthResponse;
import com.supportdesk.backend.dto.ChangePasswordRequest;
import com.supportdesk.backend.dto.DeleteAccountRequest;
import com.supportdesk.backend.dto.ForgotPasswordRequest;
import com.supportdesk.backend.dto.LoginRequest;
import com.supportdesk.backend.dto.RegisterRequest;
import com.supportdesk.backend.dto.ResetPasswordRequest;
import com.supportdesk.backend.dto.UpdateProfileRequest;
import com.supportdesk.backend.dto.UserResponse;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.service.AccountService;
import com.supportdesk.backend.service.AuthService;
import com.supportdesk.backend.service.PasswordResetService;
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
    private final PasswordResetService passwordResets;

    public AuthController(AuthService service, AccountService accounts, PasswordResetService passwordResets) {
        this.service = service;
        this.accounts = accounts;
        this.passwordResets = passwordResets;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.register(request));
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return service.login(request);
    }

    /** Always answers 204, whether or not the e-mail has an account, so it cannot be used to look people up. */
    @PostMapping("/forgot-password")
    public ResponseEntity<Void> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        passwordResets.requestReset(request.email());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        passwordResets.resetPassword(request.token(), request.password());
        return ResponseEntity.noContent().build();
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

    /** Changes the caller's own password (normal users only). Needs the current password. */
    @PatchMapping("/me/password")
    public ResponseEntity<Void> changePassword(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                               @Valid @RequestBody ChangePasswordRequest request) {
        accounts.changePassword(caller, request);
        return ResponseEntity.noContent().build();
    }

    /** Deletes the caller's own account together with all of their tickets. Needs the password. */
    @DeleteMapping("/me")
    public ResponseEntity<Void> deleteMe(@RequestAttribute(AuthUser.REQUEST_ATTRIBUTE) AuthUser caller,
                                         @Valid @RequestBody DeleteAccountRequest request) {
        accounts.deleteAccount(caller, request.password());
        return ResponseEntity.noContent().build();
    }
}
