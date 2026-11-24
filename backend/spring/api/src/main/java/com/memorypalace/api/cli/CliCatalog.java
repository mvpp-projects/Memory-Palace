package com.memorypalace.api.cli;

import com.memorypalace.api.file.service.FileService;
import com.memorypalace.api.folder.service.FolderService;
import com.memorypalace.api.tag.service.TagService;
import com.memorypalace.api.file.dto.FileDtos.*;
import com.memorypalace.api.folder.dto.FolderDtos.FolderResponse;
import com.memorypalace.api.tag.dto.TagDtos.TagResponse;
import com.memorypalace.api.user.dto.UserDtos.UserResponse;
import org.springframework.transaction.annotation.Transactional;

/** Maps entities to safe DTOs inside the transaction, including lazy associations. */
@Transactional
public class CliCatalog {
    private final FileService files;
    private final FolderService folders;
    private final TagService tags;
    public CliCatalog(FileService files, FolderService folders, TagService tags) {
        this.files = files; this.folders = folders; this.tags = tags;
    }
    public Object run(String operation, String owner, Long id, String name, Long target) {
        return switch (operation) {
            case "profile" -> UserResponse.from(folders.owner(owner));
            case "files.list" -> files.list(owner, target).stream().map(FileResponse::from).toList();
            case "files.create" -> FileResponse.from(files.create(owner, name(name, 255), target));
            case "files.get" -> FileDetailResponse.from(files.get(owner, id), files.versions(owner, id));
            case "files.rename" -> FileResponse.from(files.update(owner, id, name(name, 255)));
            case "files.move" -> FileResponse.from(files.move(owner, id, target));
            case "files.delete" -> { files.delete(owner, id); yield "File moved to trash"; }
            case "files.versions" -> files.versions(owner, id).stream().map(VersionResponse::from).toList();
            case "files.addTag" -> FileResponse.from(files.addTag(owner, id, target));
            case "files.removeTag" -> FileResponse.from(files.removeTag(owner, id, target));
            case "folders.list" -> folders.list(owner).stream().map(FolderResponse::from).toList();
            case "folders.create" -> FolderResponse.from(folders.create(owner, name(name, 255), target));
            case "folders.rename" -> FolderResponse.from(folders.update(owner, id, name(name, 255), null));
            case "folders.move" -> FolderResponse.from(folders.move(owner, id, target));
            case "folders.delete" -> { folders.delete(owner, id); yield "Folder deleted"; }
            case "tags.list" -> tags.list(owner).stream().map(TagResponse::from).toList();
            case "tags.create" -> TagResponse.from(tags.create(owner, name(name, 100)));
            case "tags.rename" -> TagResponse.from(tags.rename(owner, id, name(name, 100)));
            case "tags.delete" -> { tags.delete(owner, id); yield "Tag deleted"; }
            default -> throw new IllegalArgumentException("Unknown action");
        };
    }
    static String name(String value, int max) {
        if (value == null || value.isBlank() || value.length() > max) throw new IllegalArgumentException("Name must contain 1 to " + max + " characters");
        return value.trim();
    }
}
