package com.memorypalace.api.cli;

import com.memorypalace.api.user.entity.UserAccount;
import com.memorypalace.api.user.repository.UserAccountRepository;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CliLoginTests {
    @Test void verifiesPasswordAndReturnsStoredOwner() {
        var users = mock(UserAccountRepository.class);
        var user = new UserAccount("owner@example.com", new BCryptPasswordEncoder().encode("correct-password"), "Owner");
        when(users.findByEmailIgnoreCase("OWNER@example.com")).thenReturn(Optional.of(user));
        char[] password = "correct-password".toCharArray();
        assertEquals("owner@example.com", new CliLogin(users).authenticate(" OWNER@example.com ", password));
        assertArrayEquals(new char[password.length], password);
    }
    @Test void wrongPasswordAndUnknownAccountAreRejectedEqually() {
        var users = mock(UserAccountRepository.class);
        when(users.findByEmailIgnoreCase("owner@example.com")).thenReturn(Optional.of(
            new UserAccount("owner@example.com", new BCryptPasswordEncoder().encode("correct"), "Owner")));
        var login = new CliLogin(users);
        char[] password = "wrong".toCharArray();
        var wrong = assertThrows(IllegalArgumentException.class, () -> login.authenticate("owner@example.com", password));
        var unknown = assertThrows(IllegalArgumentException.class, () -> login.authenticate("missing@example.com", "wrong".toCharArray()));
        assertEquals(wrong.getMessage(), unknown.getMessage());
        assertArrayEquals(new char[password.length], password);
    }
}
