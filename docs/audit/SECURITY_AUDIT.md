# Dream Voyager Security Audit
Audit date: 31 December 2026. Repo base: b2b2d74. Fixes are local and uncommitted. No deploy was done.
Live checks were read-only curl requests to dreamvoyagerg.com and blog.dreamvoyagerg.com.

## Fixed locally
- Client-set price: package booking without package_id reclassified custom, never payable at client price; admin sets total_amount on confirmation.
- Admin scopes fail closed: zero rows means no scopes, missing table means empty list.
- Duplicate payments: single active initialization under row lock, SUCCESS blocks, PENDING reused, settlement rechecks booking state, duplicate or cancelled settlement flagged needs_refund with audit entry.
- JWT secret required, minimum 32 characters, hardcoded fallback removed.
- Paystack fail-closed 503 without key, explicit NGN, 15s timeouts, reduced stored metadata, crypto payment references, verify returns booking_id.
- Atomic verify, reset and refresh token consumption with conditional updates.
- Valid dummy bcrypt hash for login timing, forgot-password fully fire-and-forget.
- Newsletter public POST no longer re-subscribes unsubscribed emails.
- Delivery download checks status and expiry.
- Webhook exempt from global rate limiter, JSON 404 for unknown API routes.
- Booking PUT type validation, admin users scope cannot edit admins, last-super demotion blocked.
- Settings enforced: registration closed and email verification required flags now work.
- Six legacy Supabase scripts with hardcoded test passwords deleted.
- AdSense consent-gated and disclosed, CSP allows AdSense origins only with that gate.

## Verified good
- Bcrypt 12 rounds, signup role forced to customer, HS256 JWT with timing-safe compare, hashed rotating refresh tokens with family revocation.
- Role and scopes loaded from DB per request, deny by default scope gate.
- Parameterized SQL throughout, no injection found. No dangerouslySetInnerHTML or raw HTML markdown.
- Bearer auth only, no cookies, exact CORS allowlist, so classic CSRF does not apply.
- Webhook HMAC-SHA512 over raw body, constant time, transactional settlement with row locks.
- Secrets scan: 157 tracked files and 69 commits, no real secret values found.
- Main site headers: HSTS, CSP, nosniff, frame deny, referrer policy.

## Outstanding
- P2: access and refresh tokens in localStorage. Any XSS gets a 30 day session. Move refresh to httpOnly cookie in a dedicated change.
- P2: blog has no security headers, exposes WordPress and PHP versions, author enumeration, readme.html. Fix on WordPress host, outside repo.
- P2: no admin MFA, no per-account login lockout, 8 character password minimum.
- P2: Sentry seam wired only to global handler, no DSN, 46 local 500 handlers bypass capture.
- P3: predictable booking references, delivery file_url is not signed, maintenance_mode flag not enforced.
- Pre-deploy lockout checks: live JWT_SECRET length at least 32, owner has explicit super scope row, settings require_email_verification value checked before deploy.
