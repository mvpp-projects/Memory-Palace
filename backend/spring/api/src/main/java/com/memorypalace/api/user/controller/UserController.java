package com.memorypalace.api.user.controller;

import com.memorypalace.api.user.dto.UserDtos.UserResponse;
import com.memorypalace.api.user.repository.UserAccountRepository;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@RestController
@RequestMapping("/api/users")
public class UserController {
    private final UserAccountRepository users;

    public UserController(UserAccountRepository users) { this.users = users; }

    @GetMapping("/me")
    public UserResponse me(Authentication authentication) {
        return users.findByEmailIgnoreCase(authentication.getName())
            .map(UserResponse::from)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }
}