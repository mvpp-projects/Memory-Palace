package com.memorypalace.api.file.dto;

import com.memorypalace.api.file.entity.FileVersion;
import com.memorypalace.api.file.entity.StoredFile;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.util.List;

public final class FileDtos {
    private FileDtos() {}
    public record CreateFileRequest(@NotBlank @Size(max = 255) String name, Long folderId) {}
    public record UpdateFileRequest(@Size(max = 255) String name) {}
    public record MoveFileRequest(Long folderId) {}
    public record CreateVersionRequest(@NotBlank @Size(max = 1024) String storageKey, @NotBlank @Size(max = 255) String originalFilename, @NotBlank @Size(max = 255) String mediaType, @NotNull @PositiveOrZero Long sizeBytes) {}
    public record FileResponse(Long id, Long folderId, String name, LocalDateTime createdAt, LocalDateTime updatedAt) {
        public static FileResponse from(StoredFile file) { return new FileResponse(file.getId(), file.getFolder() == null ? null : file.getFolder().getId(), file.getName(), file.getCreatedAt(), file.getUpdatedAt()); }
    }
    public record VersionResponse(Long id, Integer versionNumber, String originalFilename, String mediaType, Long sizeBytes, LocalDateTime createdAt) {
        public static VersionResponse from(FileVersion version) { return new VersionResponse(version.getId(), version.getVersionNumber(), version.getOriginalFilename(), version.getMediaType(), version.getSizeBytes(), version.getCreatedAt()); }
    }
    public record FileDetailResponse(Long id, Long folderId, String name, LocalDateTime createdAt, LocalDateTime updatedAt, List<String> tags, List<VersionResponse> versions) {
        public static FileDetailResponse from(StoredFile file, List<FileVersion> versions) {
            return new FileDetailResponse(file.getId(), file.getFolder() == null ? null : file.getFolder().getId(), file.getName(), file.getCreatedAt(), file.getUpdatedAt(), file.getTags().stream().map(t -> t.getName()).sorted().toList(), versions.stream().map(VersionResponse::from).toList());
        }
    }
}
