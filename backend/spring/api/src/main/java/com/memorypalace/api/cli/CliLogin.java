package com.memorypalace.api.cli;

import com.memorypalace.api.user.repository.UserAccountRepository;
import java.nio.CharBuffer;
import java.util.Arrays;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

public class CliLogin {
    private final UserAccountRepository users;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
    private final String dummyHash = encoder.encode("unused-login-timing-placeholder");
    public CliLogin(UserAccountRepository users) { this.users = users; }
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
