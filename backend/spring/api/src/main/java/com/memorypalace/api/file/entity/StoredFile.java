package com.memorypalace.api.file.entity;

import com.memorypalace.api.folder.entity.Folder;
import com.memorypalace.api.tag.entity.Tag;
import com.memorypalace.api.user.entity.UserAccount;
import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "files")
public class StoredFile {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(columnDefinition = "BIGINT UNSIGNED")
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false, columnDefinition = "BIGINT UNSIGNED")
    private UserAccount owner;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "folder_id", columnDefinition = "BIGINT UNSIGNED")
    private Folder folder;
    @Column(nullable = false, length = 255)
    private String name;
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;
    @ManyToMany
    @JoinTable(name = "file_tags", joinColumns = @JoinColumn(name = "file_id"), inverseJoinColumns = @JoinColumn(name = "tag_id"))
    private Set<Tag> tags = new HashSet<>();

    protected StoredFile() {}
    public StoredFile(UserAccount owner, Folder folder, String name) { this.owner = owner; this.folder = folder; this.name = name; }
    @PrePersist void insert() { createdAt = LocalDateTime.now(); updatedAt = createdAt; }
    @PreUpdate void update() { updatedAt = LocalDateTime.now(); }
    public Long getId() { return id; }
    public UserAccount getOwner() { return owner; }
    public Folder getFolder() { return folder; }
    public String getName() { return name; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public LocalDateTime getDeletedAt() { return deletedAt; }
    public Set<Tag> getTags() { return tags; }
    public void rename(String name) { this.name = name; }
    public void moveTo(Folder folder) { this.folder = folder; }
    public void softDelete() { deletedAt = LocalDateTime.now(); }
}
