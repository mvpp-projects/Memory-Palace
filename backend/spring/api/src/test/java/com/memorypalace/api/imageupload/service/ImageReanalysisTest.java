package com.memorypalace.api.imageupload.service;

import com.memorypalace.api.imageupload.component.ImageStorage;
import com.memorypalace.api.imageupload.entity.ImageUpload;
import com.memorypalace.api.imageupload.repository.ImageUploadRepository;
import com.memorypalace.api.user.repository.UserAccountRepository;
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ImageReanalysisTest {
    private final ImageUploadRepository uploads = mock(ImageUploadRepository.class);
    private final ImageUploadService service = new ImageUploadService(uploads,
        mock(UserAccountRepository.class), mock(ImageStorage.class));

    private ImageUpload image(String category) {
        var upload = new ImageUpload(null, "photo.jpg", "image/jpeg", 100, category);
        upload.status = "ready";
        upload.analysisStatus = "complete";
        upload.analysisAttempts = 3;
        upload.analysisJson = "{\"context\":{\"caption\":\"Previous analysis\"}}";
        upload.suggestedCategoryId = "meal";
        when(uploads.lockOwned(upload.id, "owner")).thenReturn(Optional.of(upload));
        when(uploads.lockById(upload.id)).thenReturn(Optional.of(upload));
        return upload;
    }

    @ParameterizedTest
    @ValueSource(strings = {"nature", "auto"})
    void completedImageCanBeQueuedAgainAndReplacedWithoutLosingManualCategory(String category) {
        var upload = image(category);
        var previousOutput = upload.analysisJson;
        var before = Instant.now();
        service.retryAnalysis("owner", upload.id);
        assertEquals("queued", upload.analysisStatus);
        assertEquals(0, upload.analysisAttempts);
        assertFalse(upload.analysisAvailableAt.isBefore(before));
        assertEquals(previousOutput, upload.analysisJson);
        assertEquals("meal", upload.suggestedCategoryId);

        var jobs = new ImageAnalysisJobs(uploads);
        var job = jobs.claimOwned(upload.id, "owner");
        assertNotNull(job);
        assertEquals("running", upload.analysisStatus);
        assertEquals(1, upload.analysisAttempts);
        jobs.finish(job, "{\"context\":{\"caption\":\"Fresh analysis\"}}", "party", true, null);
        assertEquals("complete", upload.analysisStatus);
        assertNotEquals(previousOutput, upload.analysisJson);
        assertEquals("party", upload.suggestedCategoryId);
        assertEquals(category.equals("auto") ? "party" : "nature", upload.categoryId);
    }

    @ParameterizedTest
    @ValueSource(strings = {"queued", "running"})
    void duplicateRequestDoesNotResetExistingJob(String status) {
        var upload = image("nature");
        upload.analysisStatus = status;
        upload.analysisToken = "active-lease";
        upload.analysisAvailableAt = Instant.now().plusSeconds(900);
        var availableAt = upload.analysisAvailableAt;
        service.retryAnalysis("owner", upload.id);
        assertEquals(status, upload.analysisStatus);
        assertEquals(3, upload.analysisAttempts);
        assertEquals("active-lease", upload.analysisToken);
        assertEquals(availableAt, upload.analysisAvailableAt);
    }

    @Test void missingOrUnownedImageReturnsNotFound() {
        var error = assertThrows(ResponseStatusException.class, () -> service.retryAnalysis("owner", "missing"));
        assertEquals(HttpStatus.NOT_FOUND, error.getStatusCode());
        verify(uploads).lockOwned("missing", "owner");
    }

    @Test void deletedImageCannotBeReanalyzed() {
        var upload = image("nature");
        upload.status = "deleted";
        var error = assertThrows(ResponseStatusException.class, () -> service.retryAnalysis("owner", upload.id));
        assertEquals(HttpStatus.NOT_FOUND, error.getStatusCode());
        assertEquals("complete", upload.analysisStatus);
    }
}
