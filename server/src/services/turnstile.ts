// Cloudflare Turnstile bot protection seam (checklist 05).
// - TURNSTILE_SECRET_KEY set: every protected form must carry a valid
//   turnstile_token; verification failure (incl. network error) fails
//   closed.
// - Unset: no-op — honeypot + rate limiting remain the protection, and
//   we log that honestly instead of pretending a captcha ran.
// The site key is public and belongs to the client (TURNSTILE_SITE_KEY
// there); only the secret lives here, in env, never in code.

type Env = Record<string, string | undefined>;
type FetchFn = typeof fetch;

export interface TurnstileResult {
    ok: boolean;
    skipped: boolean; // true when no secret configured (not verified)
    reason?: string;
}

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export const turnstileConfigured = (env: Env = process.env): boolean =>
    Boolean(env.TURNSTILE_SECRET_KEY?.trim());

export const verifyTurnstile = async (
    token: unknown,
    remoteIp?: string,
    env: Env = process.env,
    fetchFn: FetchFn = fetch
): Promise<TurnstileResult> => {
    const secret = env.TURNSTILE_SECRET_KEY?.trim();
    if (!secret) {
        console.debug('[Turnstile] TURNSTILE_SECRET_KEY unset — skipping verification (honeypot + rate limit only)');
        return { ok: true, skipped: true };
    }
    if (typeof token !== 'string' || !token || token.length > 2048) {
        return { ok: false, skipped: false, reason: 'missing-token' };
    }
    try {
        const form = new URLSearchParams({ secret, response: token });
        if (remoteIp) form.set('remoteip', remoteIp);
        const response = await fetchFn(SITEVERIFY_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: form.toString(),
            signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) {
            return { ok: false, skipped: false, reason: `siteverify-http-${response.status}` };
        }
        const data: any = await response.json().catch(() => null);
        return data?.success === true
            ? { ok: true, skipped: false }
            : { ok: false, skipped: false, reason: 'siteverify-rejected' };
    } catch {
        // Fail closed: a configured captcha that cannot be checked must
        // not silently become no captcha.
        return { ok: false, skipped: false, reason: 'siteverify-unreachable' };
    }
};
