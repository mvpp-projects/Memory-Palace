package com.memorypalace.api.folder.dto;

import com.memorypalace.api.folder.entity.Folder;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;

public final class FolderDtos {
    private FolderDtos() {}
    public record CreateFolderRequest(@NotBlank @Size(max = 255) String name, Long parentId) {}
    public record UpdateFolderRequest(@Size(max = 255) String name) {}
    public record ParentFolderRequest(Long parentId) {}
    public record FolderResponse(Long id, Long parentId, String name, LocalDateTime createdAt, LocalDateTime updatedAt) {
        public static FolderResponse from(Folder folder) { return new FolderResponse(folder.getId(), folder.getParent() == null ? null : folder.getParent().getId(), folder.getName(), folder.getCreatedAt(), folder.getUpdatedAt()); }
    }
}
