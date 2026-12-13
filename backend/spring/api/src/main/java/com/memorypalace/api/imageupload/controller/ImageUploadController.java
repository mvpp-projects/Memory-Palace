package com.memorypalace.api.imageupload.controller;
import com.memorypalace.api.imageupload.component.ImageStorage;
import com.memorypalace.api.imageupload.entity.ImageUpload;
import com.memorypalace.api.imageupload.service.ImageUploadService;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.io.IOException;
import java.util.List;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/uploads")
public class ImageUploadController {
    private final ImageUploadService service;
    private final ImageStorage storage;
    public ImageUploadController(ImageUploadService service, ImageStorage storage) { this.service = service; this.storage = storage; }
    public record UploadRequest(@NotBlank @Size(max=255) String filename, @NotBlank String mediaType,
        @Positive long sizeBytes, @NotBlank String categoryId) {}
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public ImageUploadService.UploadResponse initiate(Authentication auth, @Valid @RequestBody UploadRequest request) {
        return service.initiate(auth.getName(), request.filename(), request.mediaType(), request.sizeBytes(), request.categoryId());
    }
    @PutMapping(value="/{id}/content", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public ImageUploadService.UploadResponse upload(Authentication auth, @PathVariable String id, @RequestPart("file") MultipartFile image) throws IOException {
        return service.complete(auth.getName(), id, image);
    }
    @GetMapping public List<ImageUploadService.UploadResponse> list(Authentication auth) { return service.list(auth.getName()); }
    @GetMapping("/categories")
    public List<ImageUploadService.CategoryResponse> categories(Authentication auth) { return service.categories(auth.getName()); }
    @GetMapping("/{id}/analysis")
    public ImageUploadService.AnalysisResponse analysis(Authentication auth, @PathVariable String id) {
        return service.analysis(auth.getName(), id);
    }
    @PostMapping("/{id}/analysis/retry") @ResponseStatus(HttpStatus.ACCEPTED)
    public void retryAnalysis(Authentication auth, @PathVariable String id) { service.retryAnalysis(auth.getName(), id); }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(Authentication auth, @PathVariable String id) { service.delete(auth.getName(), id); }
    @GetMapping("/{id}/{variant:thumbnail|original}")
    public ResponseEntity<Resource> image(Authentication auth, @PathVariable String id, @PathVariable String variant) throws IOException {
        ImageUpload u = service.ready(auth.getName(), id);
        boolean thumbnail = variant.equals("thumbnail");
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .header("X-Content-Type-Options", "nosniff")
            .contentType(MediaType.parseMediaType(thumbnail ? "image/png" : u.mediaType))
            .body(storage.read(u.storageKey, thumbnail));
    }
}
