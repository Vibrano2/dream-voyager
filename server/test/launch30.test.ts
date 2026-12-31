import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { canAccessOwned, isOwner, listScopeUserId } from '../src/services/ownership.js';
import { parseAttribution, parsePhoneConsent } from '../src/services/attribution.js';
import { verifyTurnstile } from '../src/services/turnstile.js';
import { buildSuspiciousEntry, maskEmail } from '../src/services/securityLog.js';
import { captureException, scrubValue, parseSentryDsn } from '../src/services/errorTracking.js';
import {
    sendMetaCapiEvent, sendGoogleEnhancedConversion, consentModeDefaults, hashEmailForAds,
} from '../src/services/marketing.js';
import {
    generateUnsubscribeToken, hashUnsubscribeToken, isPlausibleUnsubscribeToken, unsubscribeUrl,
} from '../src/services/newsletter.js';
import { listUnsubscribeHeaders } from '../src/services/emailService.js';
import { helmetOptions } from '../src/middleware/securityHeaders.js';
import { requireScope } from '../src/middleware/auth.js';

const here = dirname(fileURLToPath(import.meta.url));
const readSrc = (rel: string) => readFileSync(join(here, '..', rel), 'utf8');

// --- 01 Cross-user isolation -------------------------------------------
const userA = { id: 'user-a', scopes: [] as string[] };
const userBBooking = { id: 'bk-1', user_id: 'user-b' };
const userBPayment = { id: 'pay-1', user_id: 'user-b' };
const userBDelivery = { id: 'del-1', user_id: 'user-b' };

test('01: user A cannot access user B booking/payment/delivery', () => {
    for (const row of [userBBooking, userBPayment, userBDelivery]) {
        assert.equal(canAccessOwned(userA, row.user_id, 'bookings'), false);
        assert.equal(isOwner(userA.id, row.user_id), false);
    }
    // Owner can; bookings-scope admin can view/manage but not pay.
    assert.equal(canAccessOwned({ id: 'user-b', scopes: [] }, 'user-b', 'bookings'), true);
    const admin = { id: 'admin-1', scopes: ['bookings'] };
    assert.equal(canAccessOwned(admin, 'user-b', 'bookings'), true);
    assert.equal(isOwner(admin.id, 'user-b'), false);
    // Wrong-scope admin and missing owner are denied.
    assert.equal(canAccessOwned({ id: 'a2', scopes: ['support'] }, 'user-b', 'bookings'), false);
    assert.equal(canAccessOwned(userA, null, 'bookings'), false);
    assert.equal(canAccessOwned(userA, undefined), false);
});

test('01: list scoping never widens for non-admins', () => {
    assert.equal(listScopeUserId(userA, 'bookings'), 'user-a');
    assert.equal(listScopeUserId({ id: 'x', scopes: ['support'] }, 'bookings'), 'x');
    assert.equal(listScopeUserId({ id: 'x', scopes: ['bookings'] }, 'bookings'), null);
    assert.equal(listScopeUserId({ id: 'x', scopes: ['super'] }, 'bookings'), null);
});

test('01/03: routes scope owned queries in SQL and gate admin by scope', () => {
    const payments = readSrc('src/routes/payments.ts');
    // Initialize logic lives in the shared paymentInit service.
    const paymentInit = readSrc('src/services/paymentInit.ts');
    assert.match(paymentInit, /WHERE id = \? AND user_id = \?/); // initialize
    assert.match(payments, /payment_reference = \? AND user_id = \?/); // verify
    assert.match(payments, /WHERE pay\.user_id = \?/); // list
    const deliveries = readSrc('src/routes/deliveries.ts');
    assert.match(deliveries, /WHERE d\.user_id = \?/);
    assert.match(deliveries, /WHERE id = \? AND user_id = \?/);
    const admin = readSrc('src/routes/admin.ts');
    assert.match(admin, /router\.use\(requireAuth\)/);
    // Every admin route declares a scope (deny-by-default for unmapped).
    const routes = admin.match(/router\.(get|post|put|delete)\('[^']+'/g) ?? [];
    const gated = admin.match(/router\.(get|post|put|delete)\('[^']+', requireScope\(/g) ?? [];
    assert.equal(gated.length, routes.length);
    assert.ok(routes.length >= 10);
});

// --- 03 Admin scope deny-default (middleware behaviour) -----------------
const runScopeGate = async (req: any, ...scopes: any[]) => {
    let status = 0; let nexted = false;
    const res: any = { status: (c: number) => { status = c; return { json: () => {} }; } };
    await requireScope(...scopes)(req, res, () => { nexted = true; });
    return { status, nexted };
};

test('03: requireScope denies non-admin, wrong scope, and unmapped routes', async () => {
    assert.deepEqual(
        await runScopeGate({ user: { id: 'u' }, role: 'customer', scopes: [] }, 'bookings'),
        { status: 403, nexted: false });
    assert.deepEqual(
        await runScopeGate({ user: { id: 'u' }, role: 'admin', scopes: ['support'] }, 'bookings'),
        { status: 403, nexted: false });
    // No scopes named = super only.
    assert.deepEqual(
        await runScopeGate({ user: { id: 'u' }, role: 'admin', scopes: ['bookings'] }),
        { status: 403, nexted: false });
    assert.deepEqual(
        await runScopeGate({ user: { id: 'u' }, role: 'admin', scopes: ['super'] }),
        { status: 0, nexted: true });
    assert.deepEqual(
        await runScopeGate({ role: 'admin', scopes: ['super'] }, 'bookings'),
        { status: 401, nexted: false });
});

// --- 04 Suspicious-activity logging -------------------------------------
test('04: suspicious entry masks/hashes email, never carries password', () => {
    const entry = buildSuspiciousEntry({
        event: 'login_failed', email: 'Adaeze@Example.com', ip: '203.0.113.9',
        reason: 'invalid-credentials',
    });
    assert.equal(entry.email_masked, 'a***@example.com');
    assert.match(entry.email_hash ?? '', /^[0-9a-f]{64}$/);
    assert.equal(entry.ip, '203.0.113.9');
    assert.ok(entry.ts);
    assert.ok(!JSON.stringify(entry).includes('Adaeze'));
    assert.ok(!('password' in entry));
    assert.equal(maskEmail('not-an-email'), null);
});

// --- 05 Turnstile seam ----------------------------------------------------
test('05: turnstile no-ops unset, fails closed when set', async () => {
    const noFetch = async () => { throw new Error('must not fetch'); };
    assert.deepEqual(
        await verifyTurnstile(undefined, '1.2.3.4', {}, noFetch as any),
        { ok: true, skipped: true });
    const env = { TURNSTILE_SECRET_KEY: 'secret' };
    assert.equal((await verifyTurnstile(undefined, undefined, env, noFetch as any)).ok, false);
    const okFetch = async () => ({ ok: true, json: async () => ({ success: true }) });
    assert.deepEqual(await verifyTurnstile('tok', undefined, env, okFetch as any),
        { ok: true, skipped: false });
    const badFetch = async () => ({ ok: true, json: async () => ({ success: false }) });
    assert.equal((await verifyTurnstile('tok', undefined, env, badFetch as any)).ok, false);
    const downFetch = async () => { throw new Error('network'); };
    assert.equal((await verifyTurnstile('tok', undefined, env, downFetch as any)).ok, false);
});

// --- 06/08 Headers ---------------------------------------------------------
test('06/08: HSTS only in production, no-referrer always', () => {
    const prod: any = helmetOptions({ NODE_ENV: 'production' });
    assert.equal(prod.hsts.maxAge, 31536000);
    assert.equal(prod.hsts.includeSubDomains, true);
    assert.equal(prod.hsts.preload, false);
    const dev: any = helmetOptions({ NODE_ENV: 'development' });
    assert.equal(dev.hsts, false);
    assert.equal(prod.referrerPolicy.policy, 'no-referrer');
    // No cookies are set anywhere in the API (Bearer auth only).
    for (const f of ['src/index.ts', 'src/controllers/authController.ts', 'src/middleware/auth.ts']) {
        assert.ok(!/res\.cookie|Set-Cookie/.test(readSrc(f)), f);
    }
});

// --- 09 Error tracking seam -------------------------------------------------
test('09: sentry scrubbing redacts secrets; no-op without DSN', async () => {
    const scrubbed: any = scrubValue({
        headers: { authorization: 'Bearer x', cookie: 'a=b', 'x-ok': 'fine' },
        body: { password: 'hunter2', nested: { api_key: 'k', keep: 1 } },
    });
    assert.equal(scrubbed.headers.authorization, '[redacted]');
    assert.equal(scrubbed.headers.cookie, '[redacted]');
    assert.equal(scrubbed.headers['x-ok'], 'fine');
    assert.equal(scrubbed.body.password, '[redacted]');
    assert.equal(scrubbed.body.nested.api_key, '[redacted]');
    assert.equal(scrubbed.body.nested.keep, 1);

    let fetched = false;
    const spy = async () => { fetched = true; return { ok: true }; };
    assert.deepEqual(await captureException(new Error('boom'), {}, {}, spy as any),
        { sent: false, reason: 'SENTRY_DSN not configured' });
    assert.equal(fetched, false);
    assert.equal(parseSentryDsn('not a url'), null);
    assert.ok(parseSentryDsn('https://abc@o1.ingest.sentry.io/42'));
});

// --- 22 Unsubscribe -----------------------------------------------------------
test('22: unsubscribe token is random, hashed at rest, URL well-formed', () => {
    const token = generateUnsubscribeToken();
    assert.ok(isPlausibleUnsubscribeToken(token));
    assert.notEqual(generateUnsubscribeToken(), token);
    assert.match(hashUnsubscribeToken(token), /^[0-9a-f]{64}$/);
    assert.ok(!hashUnsubscribeToken(token).includes(token));
    assert.equal(isPlausibleUnsubscribeToken('short'), false);
    assert.equal(isPlausibleUnsubscribeToken('../../etc'), false);
    assert.equal(
        unsubscribeUrl('https://dreamvoyagerg.com/', token),
        `https://dreamvoyagerg.com/api/inquiries/newsletter/unsubscribe?token=${token}`);
    const headers = listUnsubscribeHeaders('https://x.test/unsub?token=t');
    assert.equal(headers['List-Unsubscribe'], '<https://x.test/unsub?token=t>');
    assert.equal(headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    // Endpoint wired for both GET and POST (RFC 8058).
    const inquiries = readSrc('src/routes/inquiries.ts');
    assert.match(inquiries, /router\.get\('\/newsletter\/unsubscribe'/);
    assert.match(inquiries, /router\.post\('\/newsletter\/unsubscribe'/);
});

// --- 23/30 Consent + UTM -------------------------------------------------------
test('23: phone consent only on explicit boolean true', () => {
    const now = new Date('2026-12-24T00:00:00Z');
    assert.deepEqual(parsePhoneConsent({ phone_marketing_consent: true }, now),
        { phone_marketing_consent: 1, consent_recorded_at: now });
    for (const body of [{}, { phone_marketing_consent: false },
        { phone_marketing_consent: 'true' }, { phone_marketing_consent: 1 }, null]) {
        assert.deepEqual(parsePhoneConsent(body as any, now),
            { phone_marketing_consent: 0, consent_recorded_at: null });
    }
});

test('30: attribution caps/drops invalid values, keeps valid ones', () => {
    const parsed = parseAttribution({
        utm_source: ' google ', utm_medium: 'cpc', utm_campaign: 'x'.repeat(256),
        utm_term: 42, utm_content: '', landing_page: '/packages?utm_source=google',
        referrer: 'https://example.com/' + 'a'.repeat(2000),
    });
    assert.equal(parsed.utm_source, 'google');
    assert.equal(parsed.utm_medium, 'cpc');
    assert.equal(parsed.utm_campaign, null); // over cap -> dropped, not truncated-stored
    assert.equal(parsed.utm_term, null);
    assert.equal(parsed.utm_content, null);
    assert.equal(parsed.landing_page, '/packages?utm_source=google');
    assert.equal(parsed.referrer, null);
    assert.deepEqual(parseAttribution(undefined), {
        utm_source: null, utm_medium: null, utm_campaign: null, utm_term: null,
        utm_content: null, landing_page: null, referrer: null,
    });
});

// --- 26/28/29 Marketing seams ----------------------------------------------------
test('26/28/29: marketing seams no-op unset and never fake-send', async () => {
    let fetched = false;
    const spy = async () => { fetched = true; return { ok: true }; };
    assert.deepEqual(
        await sendMetaCapiEvent({ eventName: 'Lead', email: 'a@b.com' }, {}, spy as any),
        { sent: false, skipped: true, reason: 'meta-not-configured' });
    assert.deepEqual(
        await sendGoogleEnhancedConversion({ eventName: 'Lead' }, {}, spy as any),
        { sent: false, skipped: true, reason: 'google-not-configured' });
    assert.equal(fetched, false);
    // Even configured, Google reports not-implemented instead of faking.
    const g = await sendGoogleEnhancedConversion({ eventName: 'Lead' }, {
        GOOGLE_ADS_CUSTOMER_ID: '1', GOOGLE_ADS_CONVERSION_ACTION_ID: '2',
        GOOGLE_ADS_DEVELOPER_TOKEN: '3',
    }, spy as any);
    assert.equal(g.sent, false);
    assert.equal(fetched, false);
    assert.deepEqual(consentModeDefaults(), {
        ad_storage: 'denied', ad_user_data: 'denied',
        ad_personalization: 'denied', analytics_storage: 'denied',
    });
    assert.match(hashEmailForAds(' Ada@Example.com ') ?? '', /^[0-9a-f]{64}$/);
});
