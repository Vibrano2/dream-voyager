# Dream Voyager Pre-Launch Audit
Audit date: 31 December 2026. Repo base: b2b2d74. Fixes are local and uncommitted. No deploy was done.
Live checks were read-only curl requests to dreamvoyagerg.com and blog.dreamvoyagerg.com.

## Architecture
- Client: React 19, Vite 8, TypeScript, Tailwind v4, React Router. 36 routes before fixes, 41 after (forgot, reset, verify, refund, 404).
- Server: Express 5, TypeScript, MySQL via mysql2, own auth (bcrypt 12 rounds, 15 minute JWT, 30 day rotating hashed refresh tokens), scoped multi-admin.
- Payments: Paystack hosted checkout, server initialize and verify, HMAC-SHA512 webhook over raw body. No key on server yet, fail-closed.
- Chat: Gemini gemini-3.1-flash-lite with rule-based fallback.
- Blog: WordPress 7.2 at blog.dreamvoyagerg.com, 20 posts, separate from repo.
- Hosting: Namecheap cPanel, LiteSpeed, Node Passenger API at /api, MySQL 13 tables.
- Integrations: SMTP plus Resend fallback, Turnstile seam, GA and AdSense after consent (fixed in this audit), Sentry seam without DSN.

## Headline findings
- P0: 0 confirmed security compromises. Trust P0s in UI: DEMO packages bookable, invented flight and hotel inventory, unverified claims. All fixed locally.
- P1: client-set price payable as package, admin scopes fail open to super, duplicate payments settle without refund path, JWT fallback secret, payments untested, backup not scheduled, dead auth links, brand colours missing from built CSS. All code items fixed locally except backup scheduling and live Paystack verification.
- Live evidence: homepage 200 TTFB about 1.0 to 1.7s, /api/packages 200 with 8 DEMO packages, blog 200 with 0 em dashes, main headers strong, blog headers missing.

## Verdict
NOT READY FOR PRODUCTION for real sales until Paystack test payment, real packages, backup schedule plus restore test, and pre-deploy checks in LAUNCH_READINESS_REPORT.md are done. See that file.
