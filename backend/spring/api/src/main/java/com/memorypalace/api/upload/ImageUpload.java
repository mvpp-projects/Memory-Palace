package com.memorypalace.api.upload;

import com.memorypalace.api.file.entity.StoredFile;
import com.memorypalace.api.user.entity.UserAccount;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "image_uploads")
public class ImageUpload {
    @Id @Column(length = 36) String id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", columnDefinition = "BIGINT UNSIGNED", nullable = false) UserAccount owner;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "file_id", columnDefinition = "BIGINT UNSIGNED") StoredFile file;
    @Column(nullable = false, length = 255) String filename;
    @Column(nullable = false, length = 32) String mediaType;
    @Column(nullable = false) long sizeBytes;
    @Column(nullable = false, length = 32) String categoryId;
    @Column(nullable = false, length = 16) String status;
    @Column(length = 36) String storageKey;
    @Column(nullable = false) Instant createdAt;
    @Column(nullable = false) Instant expiresAt;
    protected ImageUpload() {}
    ImageUpload(UserAccount owner, String filename, String type, long size, String category) {
        id = UUID.randomUUID().toString(); this.owner = owner; this.filename = filename;
        mediaType = type; sizeBytes = size; categoryId = category; status = "pending";
        createdAt = Instant.now(); expiresAt = createdAt.plusSeconds(900);
    }
}
