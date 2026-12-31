# Dream Voyager Bugs and Fixes
Audit date: 31 December 2026. Repo base: b2b2d74. Fixes are local and uncommitted. No deploy was done.
Live checks were read-only curl requests to dreamvoyagerg.com and blog.dreamvoyagerg.com.

## Fixed locally, with regression tests where server-side
1. DEMO packages bookable and payable in UI. Now badged DEMO not for sale, booking and payment blocked, quote via support.
2. Invented flight and hotel inventory with seats, ratings, reviews and flight numbers. Now labelled example options, fake fields removed, flight seat total mismatch fixed.
3. Unverified stats, guarantees, partnership, approval rate, ranking, fee and package count claims removed across About, Corporate, Flights, Hotels, Services, Visa, StudyVisa, Destinations, Insurance.
4. Forgot password link dead, no reset or verify pages. All three pages added and wired to existing API.
5. No 404 route, MyBookings View Details pointed at a missing route. Catch-all 404 added, link fixed, receipt download works, null package guards added.
6. Brand colour utilities missing from built CSS. Tailwind v4 theme tokens added, built CSS now contains bg-brand-skyblue.
7. Packages See All dead link, destination location filter ignored, search overflow at 320px. Fixed, aria-pressed added, cards keyboard operable.
8. TopBar phone and email not links, Agent Login wrong route, currency selector changed nothing. Fixed, currency removed, NGN label shown.
9. Admin sidebar broke mobile, dead View and Delete buttons. Mobile nav added, detail row wired, dead delete removed.
10. Chat raw server errors shown to users, no length cap. Generic error, 1000 character cap, aria-live added.
11. Server P1s: client-set price, fail-open scopes, duplicate payments, JWT fallback, non-atomic tokens, newsletter re-opt-in, delivery expiry, settings flags ignored. See SECURITY_AUDIT.md.
12. Legal pages thin and dynamic dated. Privacy, Terms and Cookies expanded, Refund page added, fixed date, links from signup, booking and payment, cookie settings control added.
13. SocialAuth buttons promised OAuth then failed. Now disabled and labelled coming soon.

## Outstanding bugs
- Maintenance mode setting stored but not enforced.
- Abandoned PENDING payment blocks new initialization until admin marks it FAILED.
- Blog security headers and version exposure, WordPress host fix needed.
- Account deletion and data export have no UI or API, handled by email request only.
- Labels without htmlFor remain in several forms, modal dialog semantics and focus traps not implemented, heading order imperfect.
- Contrast: white on brand orange is 2.35 to 1, below WCAG AA for normal text. Brand colour kept, text-safe variants still needed.
