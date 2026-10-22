package com.memorypalace.api.tag.controller;

import com.memorypalace.api.tag.entity.Tag;
import com.memorypalace.api.tag.dto.TagDtos.TagRequest;
import com.memorypalace.api.tag.dto.TagDtos.TagResponse;
import com.memorypalace.api.tag.service.TagService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/tags")
public class TagController {
    private final TagService service;
    public TagController(TagService service) { this.service = service; }

    @GetMapping public List<TagResponse> list(Authentication auth) {
        return service.list(auth.getName()).stream().map(TagResponse::from).toList();
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public TagResponse create(Authentication auth, @Valid @RequestBody TagRequest body) {
        return TagResponse.from(service.create(auth.getName(), body.name()));
    }
    @PatchMapping("/{id}")
    public TagResponse rename(Authentication auth, @PathVariable Long id, @Valid @RequestBody TagRequest body) {
        return TagResponse.from(service.rename(auth.getName(), id, body.name()));
    }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(Authentication auth, @PathVariable Long id) { service.delete(auth.getName(), id); }

}
