import type { HelmetOptions } from 'helmet';

// Helmet configuration (checklist 06/08). The API serves JSON only.
// - HSTS only in production (local dev is plain HTTP; sending HSTS
//   there would pin localhost to HTTPS). preload stays off until every
//   subdomain is confirmed HTTPS-only — the client .htaccess sends the
//   matching header for the static site.
// - Referrer-Policy: no-referrer so unsubscribe/auth tokens in URLs
//   can never leak to a third party via the Referer header.
// - No cookies are set anywhere in this API (auth is Bearer JWT), so
//   there are no cookie attributes to harden; if a cookie is ever
//   added it must be HttpOnly + Secure (prod) + SameSite=Lax or stricter.
export const helmetOptions = (env: Record<string, string | undefined> = process.env): HelmetOptions => ({
    hsts: env.NODE_ENV === 'production'
        ? { maxAge: 31536000, includeSubDomains: true, preload: false }
        : false,
    referrerPolicy: { policy: 'no-referrer' },
    frameguard: { action: 'deny' },
    noSniff: true,
    // API JSON is consumed cross-origin by the SPA (CORS governs that);
    // CORP same-origin would add nothing here.
    crossOriginResourcePolicy: { policy: 'cross-origin' },
});
