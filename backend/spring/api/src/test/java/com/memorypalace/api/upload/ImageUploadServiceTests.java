package com.memorypalace.api.upload;

import com.memorypalace.api.file.entity.StoredFile;
import com.memorypalace.api.file.repository.*;
import com.memorypalace.api.user.entity.UserAccount;
import com.memorypalace.api.user.repository.UserAccountRepository;
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.*;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.support.*;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class ImageUploadServiceTests {
    ImageUploadRepository uploads = mock(ImageUploadRepository.class);
    UserAccountRepository users = mock(UserAccountRepository.class);
    StoredFileRepository files = mock(StoredFileRepository.class);
    FileVersionRepository versions = mock(FileVersionRepository.class);
    ImageStorage storage = mock(ImageStorage.class);
    ImageUploadService service = new ImageUploadService(uploads, users, files, versions, storage);
    UserAccount owner = new UserAccount("owner@example.com", "hash", "Owner");
    MockMultipartFile image = new MockMultipartFile("file", new byte[] {1});

    @Test void anotherUserCannotUploadOrRead() throws Exception {
        when(uploads.lockOwned("id", "other@example.com")).thenReturn(Optional.empty());
        when(uploads.findByIdAndOwner_Email("id", "other@example.com")).thenReturn(Optional.empty());
        assertThrows(ResponseStatusException.class, () -> service.complete("other@example.com", "id", image));
        assertThrows(ResponseStatusException.class, () -> service.ready("other@example.com", "id"));
        verifyNoInteractions(storage);
    }
    @Test void expiredUploadDoesNotWriteObjects() throws Exception {
        var upload = new ImageUpload(owner, "a.png", "image/png", 1, "travel");
        upload.expiresAt = Instant.now().minusSeconds(1);
        when(uploads.lockOwned(upload.id, owner.getEmail())).thenReturn(Optional.of(upload));
        assertThrows(ResponseStatusException.class, () -> service.complete(owner.getEmail(), upload.id, image));
        verifyNoInteractions(storage);
    }
    @Test void completionIsIdempotentAndRollbackCleansStorage() throws Exception {
        var upload = new ImageUpload(owner, "a.png", "image/png", 1, "travel");
        when(uploads.lockOwned(upload.id, owner.getEmail())).thenReturn(Optional.of(upload));
        when(storage.save(image, "image/png", 1)).thenReturn(new ImageStorage.StoredImage("key", "image/png", 1));
        when(files.save(any())).thenAnswer(call -> call.getArgument(0));
        TransactionSynchronizationManager.initSynchronization();
        try {
            assertEquals("ready", service.complete(owner.getEmail(), upload.id, image).status());
            assertEquals("queued", upload.analysisStatus);
            assertNotNull(upload.analysisAvailableAt);
            assertEquals("ready", service.complete(owner.getEmail(), upload.id, image).status());
            verify(storage, times(1)).save(any(), anyString(), anyLong());
            for (var synchronization : TransactionSynchronizationManager.getSynchronizations())
                synchronization.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK);
            verify(storage).delete("key");
        } finally { TransactionSynchronizationManager.clearSynchronization(); }
    }
    @Test void deletedImagesCannotBeRead() {
        var upload = new ImageUpload(owner, "a.png", "image/png", 1, "travel");
        upload.file = new StoredFile(owner, null, "a.png"); upload.status = "ready"; upload.file.softDelete();
        when(uploads.findByIdAndOwner_Email(upload.id, owner.getEmail())).thenReturn(Optional.of(upload));
        assertThrows(ResponseStatusException.class, () -> service.ready(owner.getEmail(), upload.id));
    }
}
