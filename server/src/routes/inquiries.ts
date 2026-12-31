import express, { Request, Response } from 'express';
import crypto from 'crypto';
import { execute } from '../config/db.js';
import { isEmail, cleanString } from '../utils/validate.js';
import { sendInquiryNotification } from '../services/emailService.js';
import { parseAttribution, parsePhoneConsent, ATTRIBUTION_FIELDS } from '../services/attribution.js';
import { verifyTurnstile } from '../services/turnstile.js';
import {
    generateUnsubscribeToken, hashUnsubscribeToken, isPlausibleUnsubscribeToken,
} from '../services/newsletter.js';

const router = express.Router();

const INQUIRY_TYPES = ['corporate', 'insurance', 'support', 'general'];

// True when the 2026-12-24 launch30 migration has not run on this DB yet;
// callers then fall back to the legacy column set instead of 500ing the
// public forms (attribution/consent are lost for those rows only).
const isMissingColumn = (error: any): boolean => error?.code === 'ER_BAD_FIELD_ERROR';

/**
 * POST /api/inquiries
 * Public lead capture for corporate / insurance / support forms.
 * Stored in the inquiries table (admin-readable) and emailed to the team
 * when SUPPORT_EMAIL + an email transport are configured. A filled
 * honeypot field ("website") is silently accepted and dropped (bot
 * trap). When TURNSTILE_SECRET_KEY is set, turnstile_token must verify.
 * Optional contract fields: utm_*, landing_page, referrer (capped),
 * phone_marketing_consent (boolean; only explicit true is recorded).
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const body = req.body ?? {};

        if (typeof body.website === 'string' && body.website.trim()) {
            return res.status(201).json({ success: true, message: 'Inquiry received' });
        }

        const turnstile = await verifyTurnstile(body.turnstile_token, req.ip);
        if (!turnstile.ok) {
            return res.status(400).json({ error: 'Bot verification failed. Please try again.' });
        }

        const type = INQUIRY_TYPES.includes(body.type) ? body.type : 'general';
        const name = cleanString(body.name, 120);
        const email = body.email;
        const phone = body.phone === undefined ? null : cleanString(body.phone, 30, false);
        const subject = body.subject === undefined ? null : cleanString(body.subject, 200, false);
        const message = cleanString(body.message, 5000);

        if (!name || !isEmail(email) || !message || phone === null || subject === null) {
            return res.status(400).json({ error: 'Please provide your name, a valid email, and a message' });
        }

        // Optional structured extras (company, destination, dates, etc.)
        let details: Record<string, string> = {};
        if (body.details !== undefined) {
            if (!body.details || typeof body.details !== 'object' || Array.isArray(body.details)) {
                return res.status(400).json({ error: 'Invalid details' });
            }
            for (const [key, value] of Object.entries(body.details).slice(0, 20)) {
                const cleaned = cleanString(value, 500, false);
                if (cleaned === null || key.length > 50) {
                    return res.status(400).json({ error: 'Invalid details' });
                }
                if (cleaned) details[key] = cleaned;
            }
        }

        const attribution = parseAttribution(body);
        const consent = parsePhoneConsent(body);
        const id = crypto.randomUUID();
        const baseParams = [id, type, name, email, phone || null, subject || null, message, JSON.stringify(details)];
        try {
            await execute(
                `INSERT INTO inquiries (id, type, name, email, phone, subject, message, details, status,
                    utm_source, utm_medium, utm_campaign, utm_term, utm_content,
                    landing_page, referrer, phone_marketing_consent, consent_recorded_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'NEW', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [...baseParams,
                    ...ATTRIBUTION_FIELDS.map((f) => attribution[f]),
                    consent.phone_marketing_consent, consent.consent_recorded_at]
            );
        } catch (error) {
            if (!isMissingColumn(error)) throw error;
            console.warn('[inquiries] launch30 migration not applied yet, storing without attribution/consent');
            await execute(
                `INSERT INTO inquiries (id, type, name, email, phone, subject, message, details, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'NEW')`,
                baseParams
            );
        }

        // Best-effort team notification; the stored row is the source of truth.
        sendInquiryNotification({ type, name, email, phone, subject, message, details })
            .catch((err) => console.error('Inquiry notification failed:', err));

        res.status(201).json({ success: true, id, message: 'Inquiry received' });
    } catch (error) {
        console.error('Inquiry error:', error);
        res.status(500).json({ error: 'Failed to submit inquiry' });
    }
});

/**
 * POST /api/inquiries/newsletter
 * Newsletter signup. Duplicate emails are a quiet success (no
 * enumeration). This public endpoint must NOT clear unsubscribed_at
 * or rotate the unsubscribe token for an existing row: anyone can
 * submit anyone else's email, so doing either would let a stranger
 * re-subscribe an unsubscribed person or break their unsubscribe
 * link. Re-opt-in after unsubscribe needs a confirmed flow (email
 * link), not this form. Optional utm fields / landing_page/referrer
 * are persisted (latest non-null wins).
 */
router.post('/newsletter', async (req: Request, res: Response) => {
    try {
        const body = req.body ?? {};
        if (typeof body.website === 'string' && body.website.trim()) {
            return res.status(201).json({ success: true, message: 'Subscribed' });
        }
        const turnstile = await verifyTurnstile(body.turnstile_token, req.ip);
        if (!turnstile.ok) {
            return res.status(400).json({ error: 'Bot verification failed. Please try again.' });
        }
        if (!isEmail(body.email)) {
            return res.status(400).json({ error: 'Please provide a valid email' });
        }

        const attribution = parseAttribution(body);
        const tokenHash = hashUnsubscribeToken(generateUnsubscribeToken());
        try {
            await execute(
                `INSERT INTO newsletter_subscribers
                    (id, email, utm_source, utm_medium, utm_campaign, utm_term, utm_content,
                     landing_page, referrer, unsubscribe_token_hash, unsubscribed_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
                 ON DUPLICATE KEY UPDATE
                    utm_source = COALESCE(VALUES(utm_source), utm_source),
                    utm_medium = COALESCE(VALUES(utm_medium), utm_medium),
                    utm_campaign = COALESCE(VALUES(utm_campaign), utm_campaign),
                    utm_term = COALESCE(VALUES(utm_term), utm_term),
                    utm_content = COALESCE(VALUES(utm_content), utm_content),
                    landing_page = COALESCE(VALUES(landing_page), landing_page),
                    referrer = COALESCE(VALUES(referrer), referrer)`,
                [crypto.randomUUID(), body.email.toLowerCase(),
                    ...ATTRIBUTION_FIELDS.map((f) => attribution[f]), tokenHash]
            );
        } catch (error) {
            if (!isMissingColumn(error)) throw error;
            console.warn('[newsletter] launch30 migration not applied yet, storing email only');
            await execute(
                'INSERT IGNORE INTO newsletter_subscribers (id, email) VALUES (?, ?)',
                [crypto.randomUUID(), body.email.toLowerCase()]
            );
        }

        res.status(201).json({ success: true, message: 'Subscribed' });
    } catch (error) {
        console.error('Newsletter error:', error);
        res.status(500).json({ error: 'Failed to subscribe' });
    }
});

/**
 * GET|POST /api/inquiries/newsletter/unsubscribe?token=...
 * One-click unsubscribe (checklist 22). POST is the RFC 8058
 * List-Unsubscribe-Post target mail clients call without auth or a
 * confirmation page; GET is the human-clicked footer link. Idempotent:
 * repeat clicks and unknown tokens get the same generic success (no
 * enumeration, no error for mail-client retries).
 */
const unsubscribeHandler = async (req: Request, res: Response) => {
    const token = typeof req.query.token === 'string' ? req.query.token : req.body?.token;
    const wantsJson = req.method === 'POST';
    if (!isPlausibleUnsubscribeToken(token)) {
        return wantsJson
            ? res.status(400).json({ error: 'Invalid unsubscribe link' })
            : res.status(400).type('html').send(unsubscribePage(false));
    }
    try {
        await execute(
            `UPDATE newsletter_subscribers
             SET unsubscribed_at = COALESCE(unsubscribed_at, NOW(3))
             WHERE unsubscribe_token_hash = ?`,
            [hashUnsubscribeToken(token)]
        );
    } catch (error) {
        if (isMissingColumn(error)) {
            // Migration not applied: no tokens exist yet, nothing to undo.
            console.warn('[newsletter] unsubscribe before launch30 migration, no-op');
        } else {
            console.error('Unsubscribe error:', error);
            return wantsJson
                ? res.status(500).json({ error: 'Failed to unsubscribe. Please try again.' })
                : res.status(500).type('html').send(unsubscribePage(false));
        }
    }
    res.setHeader('X-Robots-Tag', 'noindex');
    return wantsJson
        ? res.status(200).json({ success: true, message: 'Unsubscribed' })
        : res.status(200).type('html').send(unsubscribePage(true));
};

const unsubscribePage = (ok: boolean): string => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${ok ? 'Unsubscribed' : 'Unsubscribe link problem'}, Dream Voyager</title></head>
<body style="font-family: Arial, sans-serif; max-width: 560px; margin: 40px auto; padding: 0 20px; line-height: 1.6;">
<h1>Dream Voyager</h1>
${ok
        ? '<p>You have been unsubscribed from our newsletter. You will not receive further marketing emails from us. Transactional emails about your bookings are unaffected.</p>'
        : '<p>This unsubscribe link is not valid. If you keep receiving our newsletter, contact <a href="mailto:info@dreamvoyagerg.com">info@dreamvoyagerg.com</a> and we will remove you.</p>'}
<p><a href="https://dreamvoyagerg.com">Return to dreamvoyagerg.com</a></p>
</body></html>`;

router.get('/newsletter/unsubscribe', unsubscribeHandler);
router.post('/newsletter/unsubscribe', unsubscribeHandler);

export default router;
