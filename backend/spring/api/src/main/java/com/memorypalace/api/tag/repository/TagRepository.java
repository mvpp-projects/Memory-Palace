package com.memorypalace.api.tag.repository;

import com.memorypalace.api.tag.entity.Tag;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TagRepository extends JpaRepository<Tag, Long> {
    List<Tag> findByOwner_IdOrderByName(Long ownerId);
    Optional<Tag> findByIdAndOwner_Id(Long id, Long ownerId);
    boolean existsByOwner_IdAndNameIgnoreCase(Long ownerId, String name);
}
