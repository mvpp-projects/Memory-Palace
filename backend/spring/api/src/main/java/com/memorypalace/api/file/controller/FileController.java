package com.memorypalace.api.file.controller;

import com.memorypalace.api.file.dto.FileDtos.CreateFileRequest;
import com.memorypalace.api.file.dto.FileDtos.CreateVersionRequest;
import com.memorypalace.api.file.dto.FileDtos.FileDetailResponse;
import com.memorypalace.api.file.dto.FileDtos.FileResponse;
import com.memorypalace.api.file.dto.FileDtos.MoveFileRequest;
import com.memorypalace.api.file.dto.FileDtos.UpdateFileRequest;
import com.memorypalace.api.file.dto.FileDtos.VersionResponse;
import com.memorypalace.api.file.entity.StoredFile;
import com.memorypalace.api.file.service.FileService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/files")
public class FileController {
    private final FileService service;
    public FileController(FileService service) { this.service = service; }

    @GetMapping public List<FileResponse> list(Authentication auth, @RequestParam(required = false) Long folderId) {
        return service.list(auth.getName(), folderId).stream().map(FileResponse::from).toList();
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public FileResponse create(Authentication auth, @Valid @RequestBody CreateFileRequest body) {
        return FileResponse.from(service.create(auth.getName(), body.name(), body.folderId()));
    }
    @GetMapping("/{id}") public FileDetailResponse get(Authentication auth, @PathVariable Long id) {
        StoredFile file = service.get(auth.getName(), id);
        return FileDetailResponse.from(file, service.versions(auth.getName(), id));
    }
    @PatchMapping("/{id}")
    public FileResponse update(Authentication auth, @PathVariable Long id, @Valid @RequestBody UpdateFileRequest body) {
        return FileResponse.from(service.update(auth.getName(), id, body.name()));
    }
    @PatchMapping("/{id}/folder")
    public FileResponse move(Authentication auth, @PathVariable Long id, @RequestBody MoveFileRequest body) {
        return FileResponse.from(service.move(auth.getName(), id, body.folderId()));
    }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(Authentication auth, @PathVariable Long id) { service.delete(auth.getName(), id); }
    @GetMapping("/{id}/versions")
    public List<VersionResponse> versions(Authentication auth, @PathVariable Long id) {
        return service.versions(auth.getName(), id).stream().map(VersionResponse::from).toList();
    }
    @PostMapping("/{id}/versions") @ResponseStatus(HttpStatus.CREATED)
    public VersionResponse addVersion(Authentication auth, @PathVariable Long id, @Valid @RequestBody CreateVersionRequest body) {
        return VersionResponse.from(service.addVersion(auth.getName(), id, body.storageKey(), body.originalFilename(), body.mediaType(), body.sizeBytes()));
    }
    @PutMapping("/{id}/tags/{tagId}")
    public FileResponse addTag(Authentication auth, @PathVariable Long id, @PathVariable Long tagId) {
        return FileResponse.from(service.addTag(auth.getName(), id, tagId));
    }
    @DeleteMapping("/{id}/tags/{tagId}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeTag(Authentication auth, @PathVariable Long id, @PathVariable Long tagId) {
        service.removeTag(auth.getName(), id, tagId);
    }

}
