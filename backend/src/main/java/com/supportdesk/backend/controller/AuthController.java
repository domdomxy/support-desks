package com.supportdesk.backend.controller;

import com.supportdesk.backend.dto.AuthResponse;
import com.supportdesk.backend.dto.LoginRequest;
import com.supportdesk.backend.dto.RegisterRequest;
import com.supportdesk.backend.dto.UserResponse;
import com.supportdesk.backend.security.AuthUser;
import com.supportdesk.backend.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService service;

    public AuthController(AuthService service) {
        this.service = service;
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
}
