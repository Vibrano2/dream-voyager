# Dream Voyager Performance Audit
Audit date: 31 December 2026. Repo base: b2b2d74. Fixes are local and uncommitted. No deploy was done.
Live checks were read-only curl requests to dreamvoyagerg.com and blog.dreamvoyagerg.com.

## Measurements
- Client build: dist about 2.0MB, main chunk 380KB raw, 122KB gzip, CSS 77KB raw, BlogDetail chunk 122KB raw. Routes lazy except Home.
- Live timing, 3 curl runs each: homepage total 0.80 to 1.86s, /api/packages 1.12 to 1.68s, /api/ 1.19 to 1.84s, blog homepage 1.08 to 1.49s with LiteSpeed cache hit. Even the no-DB API route takes over a second, pointing at TLS and Passenger overhead, not query cost.
- Local load test without DB: 50 sequential GET /api/, 50 of 50 HTTP 200, median 5.7ms, p95 61.5ms. DB-backed load test not possible without credentials and not run against live.
- No N+1 queries found. Lists use single JOIN queries. Per-request auth costs 1 profile query, plus 1 scopes query for admins, by design for instant revocation.

## Fixed locally
- Hero image: 716KB PNG to 74KB WebP, preload and fetchpriority high.
- Logo in header, footer and admin: 252KB PNG to 10KB WebP variant. Full logo kept for OG and JSON-LD.
- Immutable Cache-Control for hashed /assets/, Permissions-Policy header added.
- Home package fetches limited to 4 per category instead of 100.
- AdSense script no longer loads before consent, and CSP no longer blocks it after consent.

## Outstanding
- P2: API JSON not compressed, no cache TTL on public packages and blogs.
- P2: blog homepage HTML 186KB, no security headers, WordPress theme weight.
- P3: Unsplash heroes at width 1920 with lazy loading on LCP images, no srcset on most pages.
- P3: dozens of small lucide icon chunks add request count on lazy routes.
- P3: context values not memoized, admin and chat code eager in main chunk.
- Core Web Vitals not measured with a real browser in this audit: NOT VERIFIED.
