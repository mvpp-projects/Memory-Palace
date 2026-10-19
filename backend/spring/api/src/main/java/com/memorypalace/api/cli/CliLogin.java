package com.memorypalace.api.cli;

import com.memorypalace.api.user.repository.UserAccountRepository;
import com.memorypalace.api.user.entity.UserAccount;
import com.memorypalace.api.auth.dto.AuthDtos.RegisterRequest;
import jakarta.validation.Validator;
import java.nio.CharBuffer;
import java.util.Arrays;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

public class CliLogin {
    private final UserAccountRepository users;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
    private final String dummyHash = encoder.encode("unused-login-timing-placeholder");
    private final Validator validator;
    public CliLogin(UserAccountRepository users, Validator validator) {
        this.users = users;
        this.validator = validator;
    }

    public String signup(String email, String displayName, char[] password, char[] confirmation) {
        try {
            if (password == null || confirmation == null) {
                throw new IllegalArgumentException("Signup cancelled");
            }
            if (!Arrays.equals(password, confirmation)) {
                throw new IllegalArgumentException("Passwords do not match");
            }
            var request = new RegisterRequest(
                    email == null ? null : email.trim().toLowerCase(java.util.Locale.ROOT),
                    new String(password), displayName == null ? null : displayName.trim());
            var violations = validator.validate(request);
            if (!violations.isEmpty()) {
                throw new IllegalArgumentException(violations.stream()
                        .map(v -> v.getPropertyPath() + " " + v.getMessage())
                        .sorted().collect(java.util.stream.Collectors.joining("; ")));
            }
            if (request.email().length() > 255) {
                throw new IllegalArgumentException("Email must be at most 255 characters");
            }
            if (users.existsByEmailIgnoreCase(request.email())) {
                throw new IllegalArgumentException("Email is already registered");
            }
            return users.saveAndFlush(new UserAccount(request.email(),
                    encoder.encode(CharBuffer.wrap(password)), request.displayName())).getEmail();
        } finally {
            if (password != null) Arrays.fill(password, '\0');
            if (confirmation != null) Arrays.fill(confirmation, '\0');
        }
    }
    public String authenticate(String email, char[] password) {
        if (password == null) throw new IllegalArgumentException("Login cancelled");
        try {
            var account = users.findByEmailIgnoreCase(email == null ? "" : email.trim());
            boolean matches = encoder.matches(CharBuffer.wrap(password), account.map(a -> a.getPasswordHash()).orElse(dummyHash));
            if (account.isEmpty() || !matches) throw new IllegalArgumentException("Invalid email or password");
            return account.get().getEmail();
        } finally { Arrays.fill(password, '\0'); }
    }
}
