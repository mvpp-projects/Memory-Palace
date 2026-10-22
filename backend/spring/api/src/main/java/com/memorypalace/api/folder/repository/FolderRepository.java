package com.memorypalace.api.folder.repository;

import com.memorypalace.api.folder.entity.Folder;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FolderRepository extends JpaRepository<Folder, Long> {
    List<Folder> findByOwner_IdAndDeletedAtIsNullOrderByName(Long ownerId);
    Optional<Folder> findByIdAndOwner_IdAndDeletedAtIsNull(Long id, Long ownerId);
    long countByParent_IdAndDeletedAtIsNull(Long parentId);
}
