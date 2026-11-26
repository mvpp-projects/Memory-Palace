package com.memorypalace.api.imageupload.entity;

import com.memorypalace.api.user.entity.UserAccount;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "image_uploads")
public class ImageUpload {
    @Id @Column(length = 36) public String id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", columnDefinition = "BIGINT UNSIGNED", nullable = false) public UserAccount owner;
    @Column(nullable = false, length = 255) public String filename;
    @Column(nullable = false, length = 32) public String mediaType;
    @Column(nullable = false) public long sizeBytes;
    @Column(nullable = false, length = 32) public String categoryId;
    @Column(nullable = false, length = 16) public String status;
    @Column(length = 36) public String storageKey;
    @Column(nullable = false) public Instant createdAt;
    @Column(nullable = false) public Instant expiresAt;
    @Column(nullable = false) public boolean autoCategory;
    @Column(nullable = false, length = 16) public String analysisStatus = "not_requested";
    @Column(nullable = false) public int analysisAttempts;
    public Instant analysisAvailableAt;
    @Column(length = 36) public String analysisToken;
    @Column(length = 64) public String analysisError;
    @Column(columnDefinition = "LONGTEXT") public String analysisJson;
    @Column(length = 32) public String suggestedCategoryId;
    protected ImageUpload() {}
    public ImageUpload(UserAccount owner, String filename, String type, long size, String category) {
        id = UUID.randomUUID().toString(); this.owner = owner; this.filename = filename;
        mediaType = type; sizeBytes = size; autoCategory = "auto".equals(category);
        categoryId = autoCategory ? "everyday" : category; status = "pending";
        createdAt = Instant.now(); expiresAt = createdAt.plusSeconds(900);
    }
}
