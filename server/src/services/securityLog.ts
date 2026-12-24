import crypto from 'crypto';
import { execute, dbConfigured } from '../config/db.js';

// Suspicious-activity logging for auth endpoints (checklist 04).
// Records failed login/signup/reset/verify attempts and rate-limit hits
// as structured console JSON + a best-effort audit_log row. Never logs
// passwords, tokens, or a full email address: the email is stored as a
// SHA-256 hash (correlatable across attempts) plus a masked form.

export type SuspiciousEvent =
    | 'login_failed' | 'signup_failed' | 'password_reset_failed'
    | 'email_verify_failed' | 'forgot_password_failed' | 'rate_limited';

export interface SuspiciousEntry {
    ts: string;
    event: SuspiciousEvent;
    email_hash: string | null;
    email_masked: string | null;
    ip: string | null;
    reason: string | null;
}

export const maskEmail = (email: unknown): string | null => {
    if (typeof email !== 'string' || !email.includes('@')) return null;
    const [local, domain] = email.toLowerCase().split('@');
    if (!local || !domain) return null;
    return `${local.slice(0, 1)}***@${domain}`;
};

export const hashEmail = (email: unknown): string | null =>
    typeof email === 'string' && email.includes('@')
        ? crypto.createHash('sha256').update(email.trim().toLowerCase()).digest('hex')
        : null;

export const buildSuspiciousEntry = (input: {
    event: SuspiciousEvent;
    email?: unknown;
    ip?: string | null;
    reason?: string | null;
    now?: Date;
}): SuspiciousEntry => ({
    ts: (input.now ?? new Date()).toISOString(),
    event: input.event,
    email_hash: hashEmail(input.email),
    email_masked: maskEmail(input.email),
    ip: input.ip ?? null,
    // Reason is a short server-side code (e.g. 'invalid-credentials'),
    // never user input, so nothing sensitive can ride along.
    reason: input.reason ? String(input.reason).slice(0, 80) : null,
});

// Fire-and-forget: logging must never break or delay the auth response.
export const logSuspiciousAuth = (input: Parameters<typeof buildSuspiciousEntry>[0]): SuspiciousEntry => {
    const entry = buildSuspiciousEntry(input);
    console.warn(`[security] ${JSON.stringify(entry)}`);
    if (dbConfigured) {
        execute(
            'INSERT INTO audit_log (id, actor_id, action, target_id, details) VALUES (?, NULL, ?, NULL, ?)',
            [crypto.randomUUID(), `auth.suspicious.${entry.event}`, JSON.stringify(entry)]
        ).catch(() => { /* audit table may not be migrated yet; console line stands */ });
    }
    return entry;
};
