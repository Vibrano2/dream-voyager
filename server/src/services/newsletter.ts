import crypto from 'crypto';
import { hashToken } from './tokens.js';

// Newsletter unsubscribe tokens (checklist 22). The subscriber gets a
// random token in the List-Unsubscribe URL; only its SHA-256 hash is
// stored (unsubscribe_token_hash), so a DB leak cannot unsubscribe (or
// enumerate) anyone. The public signup form never clears
// unsubscribed_at or rotates the token for an existing row (anyone can
// submit anyone's email); re-opt-in needs a confirmed email flow.

export const generateUnsubscribeToken = (): string =>
    crypto.randomBytes(32).toString('base64url');

export const hashUnsubscribeToken = (token: string): string => hashToken(token);

export const isPlausibleUnsubscribeToken = (token: unknown): token is string =>
    typeof token === 'string' && token.length >= 20 && token.length <= 200 &&
    /^[A-Za-z0-9_-]+$/.test(token);

// Build the one-click URL for the List-Unsubscribe header / email footer.
// Base is the public API origin; the endpoint accepts GET (human click)
// and POST (RFC 8058 one-click from mail clients), no auth either way.
export const unsubscribeUrl = (apiBaseUrl: string, token: string): string =>
    `${apiBaseUrl.replace(/\/$/, '')}/api/inquiries/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
