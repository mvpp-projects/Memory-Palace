package com.memorypalace.api.file.repository;

import com.memorypalace.api.file.entity.StoredFile;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StoredFileRepository extends JpaRepository<StoredFile, Long> {
    List<StoredFile> findByOwner_IdAndDeletedAtIsNullOrderByUpdatedAtDesc(Long ownerId);
    List<StoredFile> findByOwner_IdAndFolder_IdAndDeletedAtIsNullOrderByUpdatedAtDesc(Long ownerId, Long folderId);
    List<StoredFile> findByOwner_IdAndFolderIsNullAndDeletedAtIsNullOrderByUpdatedAtDesc(Long ownerId);
    Optional<StoredFile> findByIdAndOwner_IdAndDeletedAtIsNull(Long id, Long ownerId);
    long countByFolder_IdAndDeletedAtIsNull(Long folderId);
}
