package com.memorypalace.api.tag.dto;

import com.memorypalace.api.tag.entity.Tag;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;

public final class TagDtos {
    private TagDtos() {}
    public record TagRequest(@NotBlank @Size(max = 100) String name) {}
    public record TagResponse(Long id, String name, LocalDateTime createdAt) {
        public static TagResponse from(Tag tag) { return new TagResponse(tag.getId(), tag.getName(), tag.getCreatedAt()); }
    }
}
