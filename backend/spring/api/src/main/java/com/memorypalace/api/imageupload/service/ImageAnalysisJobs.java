package com.memorypalace.api.imageupload.service;
import com.memorypalace.api.imageupload.entity.ImageUpload;
import com.memorypalace.api.imageupload.repository.ImageUploadRepository;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class ImageAnalysisJobs {
    private final ImageUploadRepository uploads;
    public ImageAnalysisJobs(ImageUploadRepository uploads) { this.uploads = uploads; }
    public record Job(String id, String key, String token) {}
    public Job claim() {
        var rows = uploads.claimable(Instant.now(), PageRequest.of(0, 1));
        if (rows.isEmpty()) return null;
        return claimRow(rows.getFirst());
    }
    public Job claimOwned(String id, String email) {
        var u = uploads.lockOwned(id, email).orElseThrow(ImageUploadService::missing);
        if (!u.status.equals("ready")) throw ImageUploadService.missing();
        if (!(u.analysisStatus.equals("queued") || u.analysisStatus.equals("running"))
            || u.analysisAvailableAt == null || u.analysisAvailableAt.isAfter(Instant.now())) return null;
        return claimRow(u);
    }
    private Job claimRow(ImageUpload u) {
        if (u.analysisAttempts >= 3) {
            u.analysisStatus = "failed"; u.analysisError = "attempts_exhausted"; u.analysisToken = null;
            return null;
        }
        u.analysisStatus = "running"; u.analysisAttempts++;
        u.analysisToken = UUID.randomUUID().toString();
        // Lease exceeds the bounded ten-minute Python request timeout.
        u.analysisAvailableAt = Instant.now().plusSeconds(900);
        return new Job(u.id, u.storageKey, u.analysisToken);
    }
    public void finish(Job job, String raw, String category, boolean complete, String error) {
        var u = uploads.lockById(job.id()).orElseThrow();
        if (!job.token().equals(u.analysisToken) || !u.status.equals("ready")) return;
        if (raw != null) u.analysisJson = raw;
        if (category != null) {
            u.suggestedCategoryId = category;
            if (u.autoCategory) u.categoryId = category;
        }
        u.analysisToken = null; u.analysisError = error;
        u.analysisStatus = complete ? "complete" : u.analysisAttempts >= 3 ? "failed" : "queued";
        u.analysisAvailableAt = Instant.now().plusSeconds(30L * u.analysisAttempts);
    }
}
