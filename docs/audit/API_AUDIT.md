# Dream Voyager API Audit
Audit date: 31 December 2026. Repo base: b2b2d74. Fixes are local and uncommitted. No deploy was done.
Live checks were read-only curl requests to dreamvoyagerg.com and blog.dreamvoyagerg.com.

## Inventory
52 endpoints: auth 9, packages 5, blogs 6, bookings 6, payments 4, deliveries 2, admin 13, inquiries 4, chat 1, root and admin-dashboard 2.
Auth: public packages, blogs, chat, inquiries, webhook by HMAC; Bearer for account routes; scoped admin for admin routes.
Rate limits: global 100 per 15 min per IP, auth 30, chat 30, inquiries 20. Webhook now exempt from global limiter.
Body cap 100kb, helmet, CORS exact allowlist, generic 500 errors, error shape mostly error string.

## Fixed locally
- Payment initialize idempotent under booking row lock, duplicate and cancelled settlement guarded.
- Paystack 503 without key, NGN explicit, timeouts, reduced metadata, booking_id in verify response.
- JSON 404 for unknown API routes.
- Booking PUT validation, settings flag enforcement, atomic token consumption.
- Payment tests added: webhook HMAC, payable rules, duplicate guards, metadata reduction, reference format. Server tests 48 to 60, all passing.

## Outstanding
- Response shapes inconsistent: bare arrays versus wrapped objects, pagination without totals or cursors, deep offset unbounded.
- No Idempotency-Key on booking creation, retried POST can duplicate bookings.
- Over-fetching: blog list returns full content, payments return metadata, 24 SELECT star queries.
- API_REFERENCE.md stale, documents client-supplied amounts and about 12 of 52 endpoints.
- No API versioning, no OpenAPI spec.
- OpenAI blog generation has no dedicated rate limit or timeout, dated models.
