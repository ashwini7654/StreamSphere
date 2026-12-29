-- =============================================================================
-- StreamSphere Indexes & Immutability Triggers (002_indexes_and_triggers.sql)
-- =============================================================================

-- Foreign key & query-path indexes
CREATE INDEX IF NOT EXISTS idx_users_role_id ON users(role_id);
CREATE INDEX IF NOT EXISTS idx_devices_user_id ON devices(user_id);

CREATE INDEX IF NOT EXISTS idx_content_items_status_category
    ON content_items(status, category_id);
CREATE INDEX IF NOT EXISTS idx_content_items_created_by
    ON content_items(created_by);

CREATE INDEX IF NOT EXISTS idx_media_assets_content_id
    ON media_assets(content_id);
CREATE INDEX IF NOT EXISTS idx_renditions_asset_id
    ON renditions(asset_id);
CREATE INDEX IF NOT EXISTS idx_thumbnails_content_id
    ON thumbnails(content_id);

CREATE INDEX IF NOT EXISTS idx_processing_jobs_asset_id
    ON processing_jobs(asset_id);
CREATE INDEX IF NOT EXISTS idx_processing_jobs_status_idempotency
    ON processing_jobs(status, idempotency_key);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_status_period
    ON subscriptions(user_id, status, current_period_end);
CREATE INDEX IF NOT EXISTS idx_subscriptions_plan_id
    ON subscriptions(plan_id);

CREATE INDEX IF NOT EXISTS idx_entitlements_user_id
    ON entitlements(user_id);
CREATE INDEX IF NOT EXISTS idx_entitlements_content_id
    ON entitlements(content_id);
CREATE INDEX IF NOT EXISTS idx_entitlements_plan_id
    ON entitlements(plan_id);

CREATE INDEX IF NOT EXISTS idx_playback_sessions_user_status
    ON playback_sessions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_playback_sessions_asset_id
    ON playback_sessions(asset_id);
CREATE INDEX IF NOT EXISTS idx_playback_sessions_device_id
    ON playback_sessions(device_id);

CREATE INDEX IF NOT EXISTS idx_watch_progress_user_id
    ON watch_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_watch_progress_content_id
    ON watch_progress(content_id);

CREATE INDEX IF NOT EXISTS idx_playlists_user_id
    ON playlists(user_id);
CREATE INDEX IF NOT EXISTS idx_playlist_items_playlist_id
    ON playlist_items(playlist_id);
CREATE INDEX IF NOT EXISTS idx_playlist_items_content_id
    ON playlist_items(content_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id
    ON audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
    ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
    ON audit_logs(created_at);

-- Enforce append-only immutability on audit_logs
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'audit_logs is append-only: % operations are prohibited', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_no_update ON audit_logs;
CREATE TRIGGER trg_audit_logs_no_update
    BEFORE UPDATE ON audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION prevent_audit_log_mutation();

DROP TRIGGER IF EXISTS trg_audit_logs_no_delete ON audit_logs;
CREATE TRIGGER trg_audit_logs_no_delete
    BEFORE DELETE ON audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION prevent_audit_log_mutation();
