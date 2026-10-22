package com.memorypalace.api.tag.entity;

import com.memorypalace.api.user.entity.UserAccount;
import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "tags", uniqueConstraints = @UniqueConstraint(name = "uk_tags_owner_name", columnNames = {"owner_id", "name"}))
public class Tag {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(columnDefinition = "BIGINT UNSIGNED")
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false, columnDefinition = "BIGINT UNSIGNED")
    private UserAccount owner;
    @Column(nullable = false, length = 100)
    private String name;
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    protected Tag() {}
    public Tag(UserAccount owner, String name) { this.owner = owner; this.name = name; }
    @PrePersist void insert() { createdAt = LocalDateTime.now(); }
    public Long getId() { return id; }
    public UserAccount getOwner() { return owner; }
    public String getName() { return name; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void rename(String name) { this.name = name; }
}
