-- Dream Voyager MySQL schema (cPanel / MariaDB / MySQL 8)
-- Translated from the Supabase/Postgres schema.sql + 2026-12-21 migrations.
-- Idempotent-ish: safe to re-run (CREATE TABLE IF NOT EXISTS).
--
-- Naming: the users table keeps the name `profiles` so API responses and
-- joins stay identical to the Supabase era; it now also holds the bcrypt
-- password hash and email-verification state (own auth, no Supabase Auth).
-- There is no RLS: the Express API is the only door to this database and
-- enforces ownership/role in every query. Never expose MySQL remotely.
--
-- Types: uuid -> CHAR(36) app-generated, jsonb/arrays -> JSON,
-- timestamptz -> DATETIME(3) UTC, boolean -> TINYINT(1), numeric -> DECIMAL.

SET NAMES utf8mb4;

-- =====================================================
-- 1. PROFILES (users + RBAC + own-auth credentials)
-- =====================================================
CREATE TABLE IF NOT EXISTS profiles (
    id CHAR(36) NOT NULL PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NULL, -- bcrypt; NULL = no password set (e.g. migrated OAuth-only)
    full_name VARCHAR(255) NULL,
    phone VARCHAR(50) NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'customer',
    avatar_url TEXT NULL,
    email_verified_at DATETIME(3) NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CONSTRAINT chk_profiles_role CHECK (role IN ('admin', 'customer', 'agent'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Refresh tokens: hashed at rest, rotating, family reuse detection.
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id CHAR(36) NOT NULL PRIMARY KEY,
    user_id CHAR(36) NOT NULL,
    family_id CHAR(36) NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at DATETIME(3) NOT NULL,
    revoked_at DATETIME(3) NULL,
    replaced_by_id CHAR(36) NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_refresh_user (user_id),
    INDEX idx_refresh_family (family_id),
    CONSTRAINT fk_refresh_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Single-use hashed tokens for email verification + password reset.
CREATE TABLE IF NOT EXISTS auth_tokens (
    id CHAR(36) NOT NULL PRIMARY KEY,
    user_id CHAR(36) NOT NULL,
    purpose VARCHAR(30) NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at DATETIME(3) NOT NULL,
    used_at DATETIME(3) NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_auth_tokens_user (user_id),
    CONSTRAINT chk_auth_tokens_purpose CHECK (purpose IN ('email_verification', 'password_reset')),
    CONSTRAINT fk_auth_tokens_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 2. PACKAGES
-- (requirements/processing_time/success_rate/universities/countries are
--  fields the admin API already accepts; included so they persist.
--  category has no CHECK: production data drifted past the old enum and
--  the API deliberately does not enum-enforce it.)
-- =====================================================
CREATE TABLE IF NOT EXISTS packages (
    id CHAR(36) NOT NULL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT NULL,
    location VARCHAR(255) NOT NULL,
    duration VARCHAR(100) NOT NULL DEFAULT '',
    price DECIMAL(12, 2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'NGN',
    rating DECIMAL(2, 1) DEFAULT 0.0,
    image_url TEXT NULL,
    category VARCHAR(50) NULL,
    featured TINYINT(1) DEFAULT 0,
    available TINYINT(1) DEFAULT 1,
    max_passengers INT DEFAULT 10,
    inclusions JSON NULL,
    exclusions JSON NULL,
    requirements TEXT NULL,
    processing_time VARCHAR(100) NULL,
    success_rate DECIMAL(5, 2) NULL,
    universities JSON NULL,
    countries JSON NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX idx_packages_category (category),
    INDEX idx_packages_available (available)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 3. BOOKINGS
-- travel_date is nullable (consultations/custom requests may not have a
-- date yet); the Postgres schema said NOT NULL but the API never enforced
-- its presence, so NOT NULL only produced 500s.
-- =====================================================
CREATE TABLE IF NOT EXISTS bookings (
    id CHAR(36) NOT NULL PRIMARY KEY,
    booking_reference VARCHAR(50) NOT NULL UNIQUE,
    user_id CHAR(36) NULL,
    package_id CHAR(36) NULL,
    passengers INT NOT NULL DEFAULT 1,
    travel_date DATE NULL,
    total_amount DECIMAL(12, 2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'NGN',
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    special_requests TEXT NULL,
    passenger_details JSON NULL,
    contact_email VARCHAR(254) NULL,
    contact_phone VARCHAR(50) NULL,
    booking_type VARCHAR(30) NOT NULL DEFAULT 'package',
    utm_source VARCHAR(255) NULL,
    utm_medium VARCHAR(255) NULL,
    utm_campaign VARCHAR(255) NULL,
    utm_term VARCHAR(255) NULL,
    utm_content VARCHAR(255) NULL,
    landing_page VARCHAR(1024) NULL,
    referrer VARCHAR(1024) NULL,
    phone_marketing_consent TINYINT(1) NOT NULL DEFAULT 0,
    consent_recorded_at DATETIME(3) NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX idx_bookings_user_id (user_id),
    INDEX idx_bookings_status (status),
    CONSTRAINT chk_bookings_status CHECK (status IN ('PENDING', 'CONFIRMED', 'PAID', 'CANCELLED', 'COMPLETED')),
    CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
    CONSTRAINT fk_bookings_package FOREIGN KEY (package_id) REFERENCES packages(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 4. PAYMENTS
-- =====================================================
CREATE TABLE IF NOT EXISTS payments (
    id CHAR(36) NOT NULL PRIMARY KEY,
    booking_id CHAR(36) NULL,
    user_id CHAR(36) NULL,
    amount DECIMAL(12, 2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'NGN',
    payment_method VARCHAR(50) DEFAULT 'paystack',
    payment_reference VARCHAR(100) NOT NULL UNIQUE,
    paystack_reference VARCHAR(100) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    metadata JSON NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX idx_payments_booking_id (booking_id),
    INDEX idx_payments_user_id (user_id),
    INDEX idx_payments_status (status),
    INDEX idx_payments_paystack_reference (paystack_reference),
    CONSTRAINT chk_payments_status CHECK (status IN ('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED')),
    CONSTRAINT fk_payments_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    CONSTRAINT fk_payments_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 5. DELIVERIES
-- =====================================================
CREATE TABLE IF NOT EXISTS deliveries (
    id CHAR(36) NOT NULL PRIMARY KEY,
    booking_id CHAR(36) NULL,
    user_id CHAR(36) NULL,
    title VARCHAR(255) NOT NULL,
    type VARCHAR(20) NOT NULL,
    file_url TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'available',
    download_count INT DEFAULT 0,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    expires_at DATETIME(3) NULL,
    INDEX idx_deliveries_user_id (user_id),
    CONSTRAINT chk_deliveries_type CHECK (type IN ('ticket', 'itinerary', 'guide', 'voucher')),
    CONSTRAINT chk_deliveries_status CHECK (status IN ('available', 'expired')),
    CONSTRAINT fk_deliveries_booking FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    CONSTRAINT fk_deliveries_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 6. BLOGS (tags TEXT[] -> JSON)
-- =====================================================
CREATE TABLE IF NOT EXISTS blogs (
    id CHAR(36) NOT NULL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    content MEDIUMTEXT NULL,
    author VARCHAR(255) NULL,
    image_url TEXT NULL,
    tags JSON NULL,
    published TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX idx_blogs_published (published)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 7. SETTINGS (single row id=1; no secret columns — secrets live in env)
-- =====================================================
CREATE TABLE IF NOT EXISTS settings (
    id INT NOT NULL PRIMARY KEY,
    site_name VARCHAR(255) DEFAULT 'Dream Voyager',
    site_email VARCHAR(254) NULL,
    support_email VARCHAR(254) NULL,
    currency VARCHAR(10) DEFAULT 'NGN',
    paystack_public_key VARCHAR(255) NULL,
    maintenance_mode TINYINT(1) DEFAULT 0,
    allow_registration TINYINT(1) DEFAULT 1,
    require_email_verification TINYINT(1) DEFAULT 1,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CONSTRAINT chk_settings_singleton CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO settings (id) VALUES (1);

-- =====================================================
-- 8. INQUIRIES + NEWSLETTER (lead capture; API-only)
-- =====================================================
CREATE TABLE IF NOT EXISTS inquiries (
    id CHAR(36) NOT NULL PRIMARY KEY,
    type VARCHAR(20) NOT NULL DEFAULT 'general',
    name VARCHAR(255) NOT NULL,
    email VARCHAR(254) NOT NULL,
    phone VARCHAR(50) NULL,
    subject VARCHAR(255) NULL,
    message TEXT NOT NULL,
    details JSON NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'NEW',
    utm_source VARCHAR(255) NULL,
    utm_medium VARCHAR(255) NULL,
    utm_campaign VARCHAR(255) NULL,
    utm_term VARCHAR(255) NULL,
    utm_content VARCHAR(255) NULL,
    landing_page VARCHAR(1024) NULL,
    referrer VARCHAR(1024) NULL,
    phone_marketing_consent TINYINT(1) NOT NULL DEFAULT 0,
    consent_recorded_at DATETIME(3) NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX idx_inquiries_status (status),
    INDEX idx_inquiries_created_at (created_at),
    CONSTRAINT chk_inquiries_type CHECK (type IN ('corporate', 'insurance', 'support', 'general')),
    CONSTRAINT chk_inquiries_status CHECK (status IN ('NEW', 'CONTACTED', 'CLOSED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
    id CHAR(36) NOT NULL PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE,
    utm_source VARCHAR(255) NULL,
    utm_medium VARCHAR(255) NULL,
    utm_campaign VARCHAR(255) NULL,
    utm_term VARCHAR(255) NULL,
    utm_content VARCHAR(255) NULL,
    landing_page VARCHAR(1024) NULL,
    referrer VARCHAR(1024) NULL,
    unsubscribe_token_hash CHAR(64) NULL UNIQUE, -- SHA-256 of token; raw token only in email links
    unsubscribed_at DATETIME(3) NULL, -- set by one-click unsubscribe; cleared on re-opt-in
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 12. MULTI-ADMIN SCOPED ROLES + AUDIT LOG (2026-12-24)
-- profiles.role stays the coarse gate; admin_scopes refines what an
-- admin may do. 'super' passes every scope check. Allocation is
-- super-only and audit-logged. See ADMIN_SETUP.md.
-- =====================================================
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

-- Existing admins keep full access until scopes are allocated.
INSERT IGNORE INTO admin_scopes (profile_id, scope)
SELECT id, 'super' FROM profiles WHERE role = 'admin';
