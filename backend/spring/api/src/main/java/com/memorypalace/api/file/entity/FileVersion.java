package com.memorypalace.api.file.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "file_versions", uniqueConstraints = @UniqueConstraint(name = "uk_file_versions_number", columnNames = {"file_id", "version_number"}))
public class FileVersion {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(columnDefinition = "BIGINT UNSIGNED")
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "file_id", nullable = false, columnDefinition = "BIGINT UNSIGNED")
    private StoredFile file;
    @Column(name = "version_number", nullable = false, columnDefinition = "INT UNSIGNED")
    private Integer versionNumber;
    @Column(name = "storage_key", nullable = false, unique = true, length = 1024, columnDefinition = "VARCHAR(1024) CHARACTER SET ascii COLLATE ascii_bin")
    private String storageKey;
    @Column(name = "original_filename", nullable = false, length = 255)
    private String originalFilename;
    @Column(name = "media_type", nullable = false, length = 255)
    private String mediaType;
    @Column(name = "size_bytes", nullable = false, columnDefinition = "BIGINT UNSIGNED")
    private Long sizeBytes;
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    protected FileVersion() {}
    public FileVersion(StoredFile file, Integer versionNumber, String storageKey, String originalFilename, String mediaType, Long sizeBytes) {
        this.file = file; this.versionNumber = versionNumber; this.storageKey = storageKey;
        this.originalFilename = originalFilename; this.mediaType = mediaType; this.sizeBytes = sizeBytes;
    }
    @PrePersist void insert() { createdAt = LocalDateTime.now(); }
    public Long getId() { return id; }
    public StoredFile getFile() { return file; }
    public Integer getVersionNumber() { return versionNumber; }
    public String getStorageKey() { return storageKey; }
    public String getOriginalFilename() { return originalFilename; }
    public String getMediaType() { return mediaType; }
    public Long getSizeBytes() { return sizeBytes; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
