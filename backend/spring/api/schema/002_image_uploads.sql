-- Apply to memory_palace after the base schema. No existing tables are modified.
CREATE TABLE image_uploads (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  owner_id BIGINT UNSIGNED NOT NULL,
  file_id BIGINT UNSIGNED NULL,
  filename VARCHAR(255) NOT NULL,
  media_type VARCHAR(32) NOT NULL,
  size_bytes BIGINT NOT NULL,
  category_id VARCHAR(32) NOT NULL,
  status VARCHAR(16) NOT NULL,
  storage_key VARCHAR(36) NULL,
  created_at DATETIME(6) NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  KEY ix_uploads_owner_status (owner_id, status),
  CONSTRAINT fk_uploads_owner FOREIGN KEY (owner_id) REFERENCES users(id),
  CONSTRAINT fk_uploads_file FOREIGN KEY (file_id) REFERENCES files(id)
) ENGINE=InnoDB;
