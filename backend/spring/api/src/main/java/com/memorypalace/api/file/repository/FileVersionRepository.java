package com.memorypalace.api.file.repository;

import com.memorypalace.api.file.entity.FileVersion;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FileVersionRepository extends JpaRepository<FileVersion, Long> {
    List<FileVersion> findByFile_IdOrderByVersionNumberDesc(Long fileId);
    java.util.Optional<FileVersion> findTopByFile_IdOrderByVersionNumberDesc(Long fileId);
    boolean existsByStorageKey(String storageKey);
}
