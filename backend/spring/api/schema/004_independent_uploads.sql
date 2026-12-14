-- Existing databases only; apply once after 002 and 003.
-- Preserve soft deletion before removing the legacy relationship.
UPDATE image_uploads u
JOIN files f ON f.id = u.file_id
SET u.status = 'deleted'
WHERE f.deleted_at IS NOT NULL;

ALTER TABLE image_uploads
  DROP FOREIGN KEY fk_uploads_file,
  DROP COLUMN file_id;
