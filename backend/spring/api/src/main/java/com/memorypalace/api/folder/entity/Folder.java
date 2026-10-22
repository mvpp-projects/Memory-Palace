package com.memorypalace.api.folder.entity;

import com.memorypalace.api.user.entity.UserAccount;
import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "folders")
public class Folder {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(columnDefinition = "BIGINT UNSIGNED")
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false, columnDefinition = "BIGINT UNSIGNED")
    private UserAccount owner;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_id", columnDefinition = "BIGINT UNSIGNED")
    private Folder parent;
    @Column(nullable = false, length = 255)
    private String name;
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;

    protected Folder() {}
    public Folder(UserAccount owner, Folder parent, String name) { this.owner = owner; this.parent = parent; this.name = name; }
    @PrePersist void insert() { createdAt = LocalDateTime.now(); updatedAt = createdAt; }
    @PreUpdate void update() { updatedAt = LocalDateTime.now(); }
    public Long getId() { return id; }
    public UserAccount getOwner() { return owner; }
    public Folder getParent() { return parent; }
    public String getName() { return name; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public LocalDateTime getDeletedAt() { return deletedAt; }
    public void rename(String name) { this.name = name; }
    public void moveTo(Folder parent) { this.parent = parent; }
    public void softDelete() { deletedAt = LocalDateTime.now(); }
}
