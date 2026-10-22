package com.memorypalace.api.file.service;

import com.memorypalace.api.file.entity.FileVersion;
import com.memorypalace.api.file.entity.StoredFile;
import com.memorypalace.api.file.repository.FileVersionRepository;
import com.memorypalace.api.file.repository.StoredFileRepository;
import com.memorypalace.api.folder.service.FolderService;
import com.memorypalace.api.tag.entity.Tag;
import com.memorypalace.api.tag.repository.TagRepository;
import com.memorypalace.api.user.entity.UserAccount;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class FileService {
    private final StoredFileRepository files;
    private final FileVersionRepository versions;
    private final TagRepository tags;
    private final FolderService folderService;

    public FileService(StoredFileRepository files, FileVersionRepository versions, TagRepository tags, FolderService folderService) {
        this.files = files; this.versions = versions; this.tags = tags; this.folderService = folderService;
    }

    @Transactional(readOnly = true)
    public List<StoredFile> list(String email, Long folderId) {
        UserAccount owner = folderService.owner(email);
        if (folderId == null) return files.findByOwner_IdAndDeletedAtIsNullOrderByUpdatedAtDesc(owner.getId());
        folderService.getFolder(folderId, owner.getId());
        return files.findByOwner_IdAndFolder_IdAndDeletedAtIsNullOrderByUpdatedAtDesc(owner.getId(), folderId);
    }

    public StoredFile create(String email, String name, Long folderId) {
        UserAccount owner = folderService.owner(email);
        var folder = folderId == null ? null : folderService.getFolder(folderId, owner.getId());
        return files.save(new StoredFile(owner, folder, name.trim()));
    }

    @Transactional(readOnly = true)
    public StoredFile get(String email, Long id) { return file(id, folderService.owner(email).getId()); }

    public StoredFile update(String email, Long id, String name) {
        StoredFile file = file(id, folderService.owner(email).getId());
        if (name != null && !name.isBlank()) file.rename(name.trim());
        return file;
    }

    public StoredFile move(String email, Long id, Long folderId) {
        UserAccount owner = folderService.owner(email);
        StoredFile file = file(id, owner.getId());
        file.moveTo(folderId == null ? null : folderService.getFolder(folderId, owner.getId()));
        return file;
    }

    public void delete(String email, Long id) { file(id, folderService.owner(email).getId()).softDelete(); }

    @Transactional(readOnly = true)
    public List<FileVersion> versions(String email, Long id) {
        file(id, folderService.owner(email).getId());
        return versions.findByFile_IdOrderByVersionNumberDesc(id);
    }

    public FileVersion addVersion(String email, Long id, String storageKey, String originalFilename, String mediaType, Long sizeBytes) {
        StoredFile file = file(id, folderService.owner(email).getId());
        if (storageKey.length() > 1024 || !storageKey.matches("[\\x20-\\x7E]+")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Storage key must be 1–1024 printable ASCII characters");
        }
        if (versions.existsByStorageKey(storageKey)) throw new ResponseStatusException(HttpStatus.CONFLICT, "Storage key is already registered");
        int nextNumber = versions.findTopByFile_IdOrderByVersionNumberDesc(id).map(v -> v.getVersionNumber() + 1).orElse(1);
        return versions.save(new FileVersion(file, nextNumber, storageKey, originalFilename.trim(), mediaType.trim(), sizeBytes));
    }

    public StoredFile addTag(String email, Long fileId, Long tagId) {
        UserAccount owner = folderService.owner(email);
        StoredFile file = file(fileId, owner.getId());
        Tag tag = tags.findByIdAndOwner_Id(tagId, owner.getId()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Tag not found"));
        file.getTags().add(tag);
        return file;
    }

    public StoredFile removeTag(String email, Long fileId, Long tagId) {
        UserAccount owner = folderService.owner(email);
        StoredFile file = file(fileId, owner.getId());
        Tag tag = tags.findByIdAndOwner_Id(tagId, owner.getId()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Tag not found"));
        file.getTags().remove(tag);
        return file;
    }

    private StoredFile file(Long id, Long ownerId) {
        return files.findByIdAndOwner_IdAndDeletedAtIsNull(id, ownerId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found"));
    }
}
