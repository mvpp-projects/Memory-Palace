package com.memorypalace.api;

import com.memorypalace.api.auth.AuthController;
import com.memorypalace.api.common.config.SecurityConfiguration;
import com.memorypalace.api.user.controller.UserController;
import com.memorypalace.api.user.entity.UserAccount;
import com.memorypalace.api.user.repository.UserAccountRepository;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.mock.web.MockHttpSession;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest({AuthController.class, UserController.class})
@Import(SecurityConfiguration.class)
class AuthSecurityTests {
    @Autowired MockMvc mvc;
    @Autowired PasswordEncoder passwords;
    @MockitoBean UserAccountRepository users;

    @Test void anonymousCannotReadProfile() throws Exception {
        mvc.perform(get("/api/users/me")).andExpect(status().isUnauthorized());
    }

    @Test void loginRequiresCsrf() throws Exception {
        mvc.perform(post("/api/auth/login").contentType("application/json")
            .content("{\"email\":\"test@example.com\",\"password\":\"wrong\"}"))
            .andExpect(status().isForbidden());
    }

    @Test void badCredentialsReturnUnauthorized() throws Exception {
        mvc.perform(post("/api/auth/login").with(csrf()).contentType("application/json")
            .content("{\"email\":\"test@example.com\",\"password\":\"wrong\"}"))
            .andExpect(status().isUnauthorized());
    }

    @Test void loginPersistsSessionAndLogoutInvalidatesIt() throws Exception {
        var account = new UserAccount("test@example.com", passwords.encode("a-long-password"), "Test");
        when(users.findByEmailIgnoreCase("test@example.com")).thenReturn(Optional.of(account));
        var result = mvc.perform(post("/api/auth/login").with(csrf()).contentType("application/json")
            .content("{\"email\":\"test@example.com\",\"password\":\"a-long-password\"}"))
            .andExpect(status().isOk()).andReturn();
        var session = (MockHttpSession) result.getRequest().getSession(false);
        mvc.perform(get("/api/users/me").session(session)).andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value("test@example.com"));
        mvc.perform(post("/api/auth/logout").session(session).with(csrf())).andExpect(status().isNoContent());
        org.junit.jupiter.api.Assertions.assertTrue(session.isInvalid());
    }
}
