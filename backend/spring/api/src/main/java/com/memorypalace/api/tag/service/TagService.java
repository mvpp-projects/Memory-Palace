package com.memorypalace.api.tag.service;

import com.memorypalace.api.tag.entity.Tag;
import com.memorypalace.api.tag.repository.TagRepository;
import com.memorypalace.api.user.entity.UserAccount;
import com.memorypalace.api.user.repository.UserAccountRepository;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class TagService {
    private final TagRepository tags;
    private final UserAccountRepository users;
    public TagService(TagRepository tags, UserAccountRepository users) { this.tags = tags; this.users = users; }

    @Transactional(readOnly = true)
    public List<Tag> list(String email) { return tags.findByOwner_IdOrderByName(owner(email).getId()); }

    public Tag create(String email, String name) {
        UserAccount owner = owner(email);
        String normalized = name.trim();
        if (tags.existsByOwner_IdAndNameIgnoreCase(owner.getId(), normalized)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Tag already exists");
        }
        return tags.save(new Tag(owner, normalized));
    }

    public Tag rename(String email, Long id, String name) {
        Long ownerId = owner(email).getId();
        Tag tag = get(id, ownerId);
        String normalized = name.trim();
        if (!tag.getName().equalsIgnoreCase(normalized) && tags.existsByOwner_IdAndNameIgnoreCase(ownerId, normalized)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Tag already exists");
        }
        tag.rename(normalized);
        return tag;
    }

    public void delete(String email, Long id) { tags.delete(get(id, owner(email).getId())); }

    public Tag get(Long id, Long ownerId) {
        return tags.findByIdAndOwner_Id(id, ownerId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Tag not found"));
    }

    private UserAccount owner(String email) {
        return users.findByEmailIgnoreCase(email).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }
}
