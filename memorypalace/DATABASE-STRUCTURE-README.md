# Memory Palace Database Structure

This document describes the initial MySQL schema for the standalone Spring Boot backend. The schema treats a file as a logical item and stores each uploaded copy as a separate version.

MySQL stores application data and file metadata. The actual file contents should be stored in private file or object storage; `file_versions.storage_key` points to the stored object. Checksums are intentionally omitted from this initial design.

## Entity relationships

```text
users 1 ── * folders
users 1 ── * files
folders 1 ── * files
folders 1 ── * folders (parent/child)
files 1 ── * file_versions
files * ── * tags (through file_tags)
```

## Table responsibilities

| Table | Purpose |
| --- | --- |
| `users` | Account and ownership identity. Passwords are stored only as secure password hashes. |
| `folders` | User-owned folders, including nested folders through `parent_id`. |
| `files` | Logical file record with a display name and optional containing folder. |
| `file_versions` | Metadata for each immutable uploaded copy and its storage key. |
| `tags` | User-defined labels. |
| `file_tags` | Join table associating files with tags. |

## MySQL setup and table creation

Run this SQL in MySQL Workbench or a MySQL client. If the database already exists, skip the `CREATE DATABASE` and `USE` statements.

```sql
CREATE DATABASE IF NOT EXISTS memory_palace
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE memory_palace;

CREATE TABLE users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  CONSTRAINT uk_users_email UNIQUE (email)
) ENGINE = InnoDB;

CREATE TABLE folders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_id BIGINT UNSIGNED NOT NULL,
  parent_id BIGINT UNSIGNED NULL,
  name VARCHAR(255) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    ON UPDATE CURRENT_TIMESTAMP(6),
  deleted_at DATETIME(6) NULL,
  PRIMARY KEY (id),
  KEY ix_folders_owner_parent (owner_id, parent_id),
  CONSTRAINT fk_folders_owner
    FOREIGN KEY (owner_id) REFERENCES users (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_folders_parent
    FOREIGN KEY (parent_id) REFERENCES folders (id)
    ON DELETE SET NULL
) ENGINE = InnoDB;

CREATE TABLE files (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_id BIGINT UNSIGNED NOT NULL,
  folder_id BIGINT UNSIGNED NULL,
  name VARCHAR(255) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
    ON UPDATE CURRENT_TIMESTAMP(6),
  deleted_at DATETIME(6) NULL,
  PRIMARY KEY (id),
  KEY ix_files_owner_folder (owner_id, folder_id),
  KEY ix_files_owner_updated (owner_id, updated_at),
  CONSTRAINT fk_files_owner
    FOREIGN KEY (owner_id) REFERENCES users (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_files_folder
    FOREIGN KEY (folder_id) REFERENCES folders (id)
    ON DELETE SET NULL
) ENGINE = InnoDB;

CREATE TABLE file_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  file_id BIGINT UNSIGNED NOT NULL,
  version_number INT UNSIGNED NOT NULL,
  storage_key VARCHAR(1024) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  media_type VARCHAR(255) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  CONSTRAINT uk_file_versions_number UNIQUE (file_id, version_number),
  CONSTRAINT uk_file_versions_storage_key UNIQUE (storage_key),
  CONSTRAINT fk_file_versions_file
    FOREIGN KEY (file_id) REFERENCES files (id)
    ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE tags (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(100) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  CONSTRAINT uk_tags_owner_name UNIQUE (owner_id, name),
  CONSTRAINT fk_tags_owner
    FOREIGN KEY (owner_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE = InnoDB;

CREATE TABLE file_tags (
  file_id BIGINT UNSIGNED NOT NULL,
  tag_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (file_id, tag_id),
  KEY ix_file_tags_tag (tag_id),
  CONSTRAINT fk_file_tags_file
    FOREIGN KEY (file_id) REFERENCES files (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_file_tags_tag
    FOREIGN KEY (tag_id) REFERENCES tags (id)
    ON DELETE CASCADE
) ENGINE = InnoDB;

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
```

## Design notes

- IDs use `BIGINT UNSIGNED AUTO_INCREMENT` for a straightforward first implementation.
- `file_versions` is append-only in normal use: uploading a replacement creates the next version number rather than overwriting the previous object.
- The current version is the row with the highest `version_number` for that file. A `current_version_id` column can be introduced later if needed.
- `deleted_at` supports a basic trash/recovery flow. It does not physically delete stored objects; cleanup should be handled by backend logic.
- Foreign keys keep references valid. The backend must also check that a folder, tag, or file belongs to the same user before associating it. A foreign key alone does not enforce ownership consistency across these records.
- Prevent folder cycles in backend logic (for example, a folder cannot be moved inside itself or one of its descendants).
- The schema does not include authentication/session tables, sharing, audit history, or storage-provider details. Those can be added when those features are designed.

## Spring Boot configuration

Keep database credentials outside this file and supply them through environment variables. A local `application.yaml` can use:

```yaml
spring:
  datasource:
    url: jdbc:mysql://localhost:3306/memory_palace
    username: ${DB_USERNAME}
    password: ${DB_PASSWORD}
```

For a shared or production database, create schema changes through versioned migrations rather than relying on Hibernate to alter tables automatically. Keep migration scripts in source control and use Hibernate schema validation once the schema is established.

## Image upload extension

After creating the base tables, apply [`002_image_uploads.sql`](../backend/spring/api/schema/002_image_uploads.sql) once. It adds owner-scoped pending/ready upload records, category mapping, expiry, and a link to the resulting file. Originals and thumbnails live under `STORAGE_ROOT`; their bytes are not stored in MySQL.
