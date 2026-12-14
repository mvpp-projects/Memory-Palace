package com.memorypalace.api.imageupload.service;

import com.memorypalace.api.imageupload.component.ImageStorage;
import com.memorypalace.api.imageupload.controller.ImageUploadController;
import com.memorypalace.api.imageupload.entity.ImageUpload;
import com.memorypalace.api.imageupload.repository.ImageUploadRepository;
import com.memorypalace.api.user.entity.UserAccount;
import com.memorypalace.api.user.repository.UserAccountRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ImageCategoriesTest {
    private final ImageUploadRepository uploads = mock(ImageUploadRepository.class);
    private final UserAccountRepository users = mock(UserAccountRepository.class);
    private final ImageStorage storage = mock(ImageStorage.class);
    private final ImageUploadService service = new ImageUploadService(uploads, users, storage);

    @Test void categoriesComeFromAuthenticatedOwnersReadyUploadsAndAreDistinctAndSorted() {
        when(uploads.readyCategories("owner")).thenReturn(List.of("party", "get-together", "party", "auto", "all", " "));
        var auth = mock(Authentication.class);
        when(auth.getName()).thenReturn("owner");
        var result = new ImageUploadController(service, storage).categories(auth);
        assertEquals(List.of("get-together", "party"), result.stream().map(ImageUploadService.CategoryResponse::id).toList());
        assertEquals("get-together", result.getFirst().name());
        verify(uploads).readyCategories("owner");
        verifyNoMoreInteractions(uploads);
    }

    @Test void newAccountHasNoInventedCategories() {
        when(uploads.readyCategories("new")).thenReturn(List.of());
        assertTrue(service.categories("new").isEmpty());
    }

    @Test void categoryDiscoveryIsScopedToEachOwner() {
        when(uploads.readyCategories("alice")).thenReturn(List.of("party"));
        when(uploads.readyCategories("bob")).thenReturn(List.of("picnic"));
        assertEquals(List.of("party"), service.categories("alice").stream().map(ImageUploadService.CategoryResponse::id).toList());
        assertEquals(List.of("picnic"), service.categories("bob").stream().map(ImageUploadService.CategoryResponse::id).toList());
    }

    @Test void uploadsAcceptOwnedGeneratedCategoriesAndKeepManualPlacement() {
        when(uploads.existsByOwner_EmailAndStatusAndCategoryId("owner", "ready", "get-together")).thenReturn(true);
        when(users.findByEmailIgnoreCase("owner")).thenReturn(Optional.of(new UserAccount("owner", "hash", "Owner")));
        when(uploads.save(any(ImageUpload.class))).thenAnswer(call -> call.getArgument(0));
        var result = service.initiate("owner", "photo.jpg", "image/jpeg", 100, "get-together");
        assertEquals("get-together", result.categoryId());
        assertFalse(result.autoCategory());
    }

    @Test void newAccountCanUploadAutomaticallyWithoutExistingCategories() {
        when(users.findByEmailIgnoreCase("owner")).thenReturn(Optional.of(new UserAccount("owner", "hash", "Owner")));
        when(uploads.save(any(ImageUpload.class))).thenAnswer(call -> call.getArgument(0));
        var result = service.initiate("owner", "photo.jpg", "image/jpeg", 100, "auto");
        assertTrue(result.autoCategory());
        assertEquals("", result.categoryId());
        verify(uploads, never()).existsByOwner_EmailAndStatusAndCategoryId(any(), any(), any());
    }

    @Test void anotherOwnersOrDeletedOnlyCategoryCannotBeUsedForManualUpload() {
        when(uploads.existsByOwner_EmailAndStatusAndCategoryId("owner", "ready", "private-event")).thenReturn(false);
        var error = assertThrows(ResponseStatusException.class,
            () -> service.initiate("owner", "photo.jpg", "image/jpeg", 100, "private-event"));
        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verify(uploads).existsByOwner_EmailAndStatusAndCategoryId("owner", "ready", "private-event");
        verify(uploads, never()).save(any());
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "all", "ALL", "AUTO", "a category longer than thirty two characters", " party", "party\nroom"})
    void invalidAndReservedManualIdsAreRejectedBeforeRepositoryLookup(String category) {
        assertThrows(ResponseStatusException.class,
            () -> service.initiate("owner", "photo.jpg", "image/jpeg", 100, category));
        verifyNoInteractions(uploads, users);
    }
}
