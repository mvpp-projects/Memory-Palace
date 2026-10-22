package com.memorypalace.api.folder.controller;

import com.memorypalace.api.folder.entity.Folder;
import com.memorypalace.api.folder.dto.FolderDtos.CreateFolderRequest;
import com.memorypalace.api.folder.dto.FolderDtos.FolderResponse;
import com.memorypalace.api.folder.dto.FolderDtos.ParentFolderRequest;
import com.memorypalace.api.folder.dto.FolderDtos.UpdateFolderRequest;
import com.memorypalace.api.folder.service.FolderService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/folders")
public class FolderController {
    private final FolderService service;
    public FolderController(FolderService service) { this.service = service; }

    @GetMapping public List<FolderResponse> list(Authentication auth) {
        return service.list(auth.getName()).stream().map(FolderResponse::from).toList();
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public FolderResponse create(Authentication auth, @Valid @RequestBody CreateFolderRequest body) {
        return FolderResponse.from(service.create(auth.getName(), body.name(), body.parentId()));
    }
    @PatchMapping("/{id}")
    public FolderResponse update(Authentication auth, @PathVariable Long id, @Valid @RequestBody UpdateFolderRequest body) {
        return FolderResponse.from(service.update(auth.getName(), id, body.name(), null));
    }
    @PatchMapping("/{id}/parent")
    public FolderResponse move(Authentication auth, @PathVariable Long id, @RequestBody ParentFolderRequest body) {
        return FolderResponse.from(service.move(auth.getName(), id, body.parentId()));
    }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(Authentication auth, @PathVariable Long id) { service.delete(auth.getName(), id); }

}
