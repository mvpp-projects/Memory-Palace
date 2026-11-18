-- Apply once after 002_image_uploads.sql. Existing images remain not_requested;
-- use the authenticated retry endpoint to enqueue them explicitly.
ALTER TABLE image_uploads
    ADD COLUMN auto_category BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN analysis_status VARCHAR(16) NOT NULL DEFAULT 'not_requested',
    ADD COLUMN analysis_attempts INT NOT NULL DEFAULT 0,
    ADD COLUMN analysis_available_at DATETIME(6) NULL,
    ADD COLUMN analysis_token VARCHAR(36) NULL,
    ADD COLUMN analysis_error VARCHAR(64) NULL,
    ADD COLUMN analysis_json LONGTEXT NULL,
    ADD COLUMN suggested_category_id VARCHAR(32) NULL,
    ADD INDEX idx_image_analysis_queue (analysis_status, analysis_available_at);
