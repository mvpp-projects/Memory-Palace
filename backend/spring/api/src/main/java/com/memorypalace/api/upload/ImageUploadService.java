package com.memorypalace.api.upload;

import com.memorypalace.api.file.entity.StoredFile;
import com.memorypalace.api.file.entity.FileVersion;
import com.memorypalace.api.file.repository.StoredFileRepository;
import com.memorypalace.api.file.repository.FileVersionRepository;
import com.memorypalace.api.user.repository.UserAccountRepository;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class ImageUploadService {
    static final Set<String> CATEGORIES = Set.of("everyday", "travel", "family", "friends", "nature", "celebrations", "food", "pets", "city", "adventure", "art", "work", "quiet");
    private final ImageUploadRepository uploads;
    private final UserAccountRepository users;
    private final StoredFileRepository files;
    private final FileVersionRepository versions;
    private final ImageStorage storage;
    public ImageUploadService(ImageUploadRepository uploads, UserAccountRepository users, StoredFileRepository files, FileVersionRepository versions, ImageStorage storage) {
        this.uploads = uploads; this.users = users; this.files = files; this.versions = versions; this.storage = storage;
    }
    public record UploadResponse(String id, String status, String uploadUrl, Instant expiresAt, Long fileId,
        String title, String categoryId, Instant createdAt, String thumbnailUrl, String originalUrl,
        String analysisStatus, String suggestedCategoryId, boolean autoCategory) {}
    private UploadResponse response(ImageUpload u) {
        String base = "/api/uploads/" + u.id;
        return new UploadResponse(u.id, u.status, base + "/content", u.expiresAt, u.file == null ? null : u.file.getId(),
            u.filename, u.categoryId, u.createdAt, u.status.equals("ready") ? base + "/thumbnail" : null,
            u.status.equals("ready") ? base + "/original" : null, u.analysisStatus, u.suggestedCategoryId, u.autoCategory);
    }
    public UploadResponse initiate(String email, String filename, String type, long size, String category) {
        if (!Set.of("image/jpeg", "image/png").contains(type) || size <= 0 || size > LocalImageStorage.MAX_BYTES || !(CATEGORIES.contains(category) || "auto".equals(category)))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a fragment and a JPEG or PNG image up to 20 MB.");
        var owner = users.findByEmailIgnoreCase(email).orElseThrow(ImageUploadService::missing);
        return response(uploads.save(new ImageUpload(owner, filename.trim(), type, size, category)));
    }
    public UploadResponse complete(String email, String id, MultipartFile image) throws IOException {
        ImageUpload u = uploads.lockOwned(id, email).orElseThrow(ImageUploadService::missing);
        if (u.status.equals("ready") && u.file.getDeletedAt() == null) return response(u);
        if (!u.status.equals("pending") || u.expiresAt.isBefore(Instant.now()))
            throw new ResponseStatusException(HttpStatus.GONE, "Upload expired. Select the image again.");
        ImageStorage.StoredImage saved = storage.save(image, u.mediaType, u.sizeBytes);
        // Remove newly written objects if the database transaction cannot commit.
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    try { storage.delete(saved.key()); }
                    catch (IOException e) { org.slf4j.LoggerFactory.getLogger(ImageUploadService.class).error("Upload rollback cleanup failed", e); }
                }
            }
        });
        u.file = files.save(new StoredFile(u.owner, null, u.filename));
        versions.save(new FileVersion(u.file, 1, saved.key(), u.filename, saved.mediaType(), saved.size()));
        u.storageKey = saved.key(); u.status = "ready";
        u.analysisStatus = "queued"; u.analysisAvailableAt = Instant.now();
        return response(u);
    }
    @Transactional(readOnly = true)
    public List<UploadResponse> list(String email) {
        return uploads.findByOwner_EmailAndStatusAndFile_DeletedAtIsNullOrderByCreatedAtDesc(email, "ready").stream().map(this::response).toList();
    }
    @Transactional(readOnly = true)
    public ImageUpload ready(String email, String id) {
        ImageUpload u = uploads.findByIdAndOwner_Email(id, email).orElseThrow(ImageUploadService::missing);
        if (!u.status.equals("ready") || u.file == null || u.file.getDeletedAt() != null) throw missing();
        return u;
    }
    public void delete(String email, String id) {
        ImageUpload u = uploads.lockOwned(id, email).orElseThrow(ImageUploadService::missing);
        if (u.file != null) u.file.softDelete();
        u.status = "deleted";
        // Retain objects for the existing trash/recovery model; access is revoked immediately.
    }
    public record AnalysisResponse(String status, int attempts, String error, String suggestedCategoryId,
                                   tools.jackson.databind.JsonNode output) {}
    @Transactional(readOnly = true)
    public UploadResponse get(String email, String id) { return response(ready(email, id)); }
    @Transactional(readOnly = true)
    public org.springframework.core.io.Resource content(String email, String id, boolean thumbnail) throws IOException {
        return storage.read(ready(email, id).storageKey, thumbnail);
    }
    @Transactional(readOnly = true)
    public AnalysisResponse analysis(String email, String id) {
        var u = ready(email, id);
        return new AnalysisResponse(u.analysisStatus, u.analysisAttempts, u.analysisError, u.suggestedCategoryId,
            u.analysisJson == null ? null : new tools.jackson.databind.ObjectMapper().readTree(u.analysisJson));
    }
    public void retryAnalysis(String email, String id) {
        var u = uploads.lockOwned(id, email).orElseThrow(ImageUploadService::missing);
        if (!u.status.equals("ready") || u.file == null || u.file.getDeletedAt() != null) throw missing();
        if (u.analysisStatus.equals("running") || u.analysisStatus.equals("queued")) return;
        u.analysisStatus = "queued"; u.analysisAttempts = 0; u.analysisAvailableAt = Instant.now();
        u.analysisError = null; u.analysisToken = null;
    }
    static ResponseStatusException missing() { return new ResponseStatusException(HttpStatus.NOT_FOUND, "Image not found"); }
}
