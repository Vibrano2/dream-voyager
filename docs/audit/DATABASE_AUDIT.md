# Dream Voyager Database Audit
Audit date: 31 December 2026. Repo base: b2b2d74. Fixes are local and uncommitted. No deploy was done.
Live checks were read-only curl requests to dreamvoyagerg.com and blog.dreamvoyagerg.com.

## Structure
MySQL schema, 13 tables: profiles, refresh_tokens, auth_tokens, packages, bookings, payments, deliveries, blogs, settings, inquiries, newsletter_subscribers, admin_scopes, audit_log. InnoDB, utf8mb4.
11 foreign keys with sensible delete actions, 7 unique constraints beyond primary keys, about 20 secondary indexes, CHECK enums for status, role, type, purpose and scope.
Parameterized queries throughout. Payment settlement and admin allocation transactional with row locks.

## Fixed locally
- Token consumption and refresh rotation atomic via conditional updates.
- Payment initialization and settlement state checks under row locks.
- Admin demotion clears scope rows transactionally, last-super guard on users endpoint.

## Outstanding
- P1: backup script exists and is well built, but not scheduled, no off-server copy proven, no restore test evidenced. RPO unknown. Backups include server env if present, treat as secret-bearing.
- P2: no migration runner or version table, manual imports, schema re-run does not add columns, drift masked by code fallbacks.
- P2: deleting a profile cascades to bookings, payments and deliveries, destroying financial history. No soft delete.
- P3: missing CHECK constraints for non-negative amounts, passengers, rating range. paystack_reference indexed but not unique.
- P3: index gaps at scale, no token or audit retention cleanup, UUID primary keys fragment indexes as tables grow.
- Legacy Postgres schema tree still in repo beside live MySQL schema. Remove or archive to avoid running the wrong one.
