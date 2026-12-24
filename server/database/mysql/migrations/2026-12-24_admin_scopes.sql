-- Multi-admin scoped roles + audit log (2026-12-24).
-- Idempotent: safe to re-run. Run on the live DB BEFORE deploying the
-- API build that uses it (phpMyAdmin → Import, or mysql CLI).
-- Existing admins are granted 'super' so nobody is locked out;
-- allocate narrower scopes afterwards in Admin → Admins.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS admin_scopes (
    profile_id CHAR(36) NOT NULL,
    scope VARCHAR(30) NOT NULL,
    granted_by CHAR(36) NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (profile_id, scope),
    INDEX idx_admin_scopes_scope (scope),
    CONSTRAINT chk_admin_scopes_scope CHECK (scope IN
        ('super', 'support', 'catalogue', 'bookings', 'finance', 'users', 'settings', 'analytics')),
    CONSTRAINT fk_admin_scopes_profile FOREIGN KEY (profile_id)
        REFERENCES profiles(id) ON DELETE CASCADE,
    CONSTRAINT fk_admin_scopes_granted_by FOREIGN KEY (granted_by)
        REFERENCES profiles(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_log (
    id CHAR(36) NOT NULL PRIMARY KEY,
    actor_id CHAR(36) NULL,
    action VARCHAR(80) NOT NULL,
    target_id CHAR(36) NULL,
    details JSON NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_audit_actor (actor_id),
    INDEX idx_audit_target (target_id),
    INDEX idx_audit_action (action),
    CONSTRAINT fk_audit_actor FOREIGN KEY (actor_id)
        REFERENCES profiles(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO admin_scopes (profile_id, scope)
SELECT id, 'super' FROM profiles WHERE role = 'admin';
