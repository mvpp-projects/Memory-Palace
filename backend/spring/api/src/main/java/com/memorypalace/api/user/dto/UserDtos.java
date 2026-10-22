package com.memorypalace.api.user.dto;

import com.memorypalace.api.user.entity.UserAccount;

public final class UserDtos {
    private UserDtos() {}

    public record UserResponse(Long id, String email, String displayName) {
        public static UserResponse from(UserAccount user) {
            return new UserResponse(user.getId(), user.getEmail(), user.getDisplayName());
        }
    }
}