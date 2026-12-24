-- Dream Voyager 30-point launch checklist (2026-12-24): items 22/23/30.
-- Idempotent: safe to re-run (columns are added only when missing, via
-- information_schema checks — portable across MySQL 8 and MariaDB).
-- Run on the live DB BEFORE deploying the API build that writes these
-- columns (phpMyAdmin → Import, or mysql CLI). The API also falls back
-- to the legacy column set if this has not run yet, so public forms do
-- not 500 either way — but attribution/consent/unsubscribe only work
-- once this migration is applied. NOT run live by the change that
-- added this file.

SET NAMES utf8mb4;

DELIMITER $$
DROP PROCEDURE IF EXISTS dv_add_column$$
CREATE PROCEDURE dv_add_column(
    IN p_table VARCHAR(64), IN p_column VARCHAR(64), IN p_definition VARCHAR(255)
)
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = p_table AND COLUMN_NAME = p_column
    ) THEN
        SET @dv_sql = CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN `', p_column, '` ', p_definition);
        PREPARE dv_stmt FROM @dv_sql;
        EXECUTE dv_stmt;
        DEALLOCATE PREPARE dv_stmt;
    END IF;
END$$
DELIMITER ;

-- 30. UTM attribution (inquiries, bookings, newsletter_subscribers)
CALL dv_add_column('inquiries', 'utm_source',   'VARCHAR(255) NULL');
CALL dv_add_column('inquiries', 'utm_medium',   'VARCHAR(255) NULL');
CALL dv_add_column('inquiries', 'utm_campaign', 'VARCHAR(255) NULL');
CALL dv_add_column('inquiries', 'utm_term',     'VARCHAR(255) NULL');
CALL dv_add_column('inquiries', 'utm_content',  'VARCHAR(255) NULL');
CALL dv_add_column('inquiries', 'landing_page', 'VARCHAR(1024) NULL');
CALL dv_add_column('inquiries', 'referrer',     'VARCHAR(1024) NULL');

CALL dv_add_column('bookings', 'utm_source',   'VARCHAR(255) NULL');
CALL dv_add_column('bookings', 'utm_medium',   'VARCHAR(255) NULL');
CALL dv_add_column('bookings', 'utm_campaign', 'VARCHAR(255) NULL');
CALL dv_add_column('bookings', 'utm_term',     'VARCHAR(255) NULL');
CALL dv_add_column('bookings', 'utm_content',  'VARCHAR(255) NULL');
CALL dv_add_column('bookings', 'landing_page', 'VARCHAR(1024) NULL');
CALL dv_add_column('bookings', 'referrer',     'VARCHAR(1024) NULL');

CALL dv_add_column('newsletter_subscribers', 'utm_source',   'VARCHAR(255) NULL');
CALL dv_add_column('newsletter_subscribers', 'utm_medium',   'VARCHAR(255) NULL');
CALL dv_add_column('newsletter_subscribers', 'utm_campaign', 'VARCHAR(255) NULL');
CALL dv_add_column('newsletter_subscribers', 'utm_term',     'VARCHAR(255) NULL');
CALL dv_add_column('newsletter_subscribers', 'utm_content',  'VARCHAR(255) NULL');
CALL dv_add_column('newsletter_subscribers', 'landing_page', 'VARCHAR(1024) NULL');
CALL dv_add_column('newsletter_subscribers', 'referrer',     'VARCHAR(1024) NULL');

-- 23. Phone marketing consent (only explicit true is ever stored as 1)
CALL dv_add_column('inquiries', 'phone_marketing_consent', 'TINYINT(1) NOT NULL DEFAULT 0');
CALL dv_add_column('inquiries', 'consent_recorded_at', 'DATETIME(3) NULL');
CALL dv_add_column('bookings', 'phone_marketing_consent', 'TINYINT(1) NOT NULL DEFAULT 0');
CALL dv_add_column('bookings', 'consent_recorded_at', 'DATETIME(3) NULL');

-- 22. One-click unsubscribe: only the SHA-256 hash of the token is stored.
-- Existing subscribers get NULL (no token yet): they receive one when
-- they next subscribe, or one must be issued before the first marketing
-- send — never send marketing mail without a working unsubscribe URL.
CALL dv_add_column('newsletter_subscribers', 'unsubscribe_token_hash', 'CHAR(64) NULL UNIQUE');
CALL dv_add_column('newsletter_subscribers', 'unsubscribed_at', 'DATETIME(3) NULL');

DROP PROCEDURE IF EXISTS dv_add_column;
