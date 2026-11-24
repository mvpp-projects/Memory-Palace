package com.memorypalace.api.upload;

import com.memorypalace.api.common.config.SecurityConfiguration;
import com.memorypalace.api.user.repository.UserAccountRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.mock.web.MockMultipartFile;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(ImageUploadController.class)
@Import(SecurityConfiguration.class)
class ImageUploadControllerTests {
    @Autowired MockMvc mvc;
    @MockitoBean ImageUploadService service;
    @MockitoBean ImageStorage storage;
    @MockitoBean UserAccountRepository users;
    @Test void imagesRequireAuthentication() throws Exception {
        mvc.perform(get("/api/uploads/id/thumbnail")).andExpect(status().isUnauthorized());
        verifyNoInteractions(service, storage);
    }
    @Test void analysisRequiresAuthenticationAndRetryRequiresCsrf() throws Exception {
        mvc.perform(get("/api/uploads/id/analysis")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/uploads/id/analysis/retry").with(user("a@example.com")))
            .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }
    @Test void multipartRequiresCsrf() throws Exception {
        mvc.perform(multipart("/api/uploads/id/content").file(new MockMultipartFile("file", new byte[]{1}))
            .with(request -> { request.setMethod("PUT"); return request; }).with(user("a@example.com")))
            .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }
    @Test void multipartPutBindsFileAndCurrentUser() throws Exception {
        mvc.perform(multipart("/api/uploads/id/content").file(new MockMultipartFile("file", "a.png", "image/png", new byte[]{1}))
            .with(request -> { request.setMethod("PUT"); return request; }).with(user("a@example.com")).with(csrf()))
            .andExpect(status().isOk());
        verify(service).complete(eq("a@example.com"), eq("id"), any());
    }
    @Test void rejectedOwnershipDoesNotReadStorage() throws Exception {
        when(service.ready("other@example.com", "id")).thenThrow(ImageUploadService.missing());
        mvc.perform(get("/api/uploads/id/original").with(user("other@example.com")))
            .andExpect(status().isNotFound());
        verifyNoInteractions(storage);
    }
}
