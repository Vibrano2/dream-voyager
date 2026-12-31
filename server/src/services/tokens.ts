import crypto from 'crypto';

// Own auth tokens, replacing Supabase Auth.
// Access token: short-lived HS256 JWT signed with JWT_SECRET.
// Refresh token: opaque random string, only its SHA-256 hash is stored,
// rotated on every use; reuse of a rotated token revokes the whole family.

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const EMAIL_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // verification: 24h
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // password reset: 1h

const base64url = (input: Buffer | string): string =>
    Buffer.from(input).toString('base64url');

// JWT_SECRET is required and must be at least 32 characters, in every
// environment except tests. There is no hardcoded fallback secret:
// a known fallback would let anyone forge access tokens. index.ts
// also refuses to boot without a valid secret.
export const jwtSecret = (): string => {
    const secret = process.env.JWT_SECRET;
    if (process.env.NODE_ENV === 'test') {
        return secret && secret.length >= 32
            ? secret
            : 'test-only-secret-at-least-32-characters-long';
    }
    if (!secret || secret.length < 32) {
        throw new Error('JWT_SECRET must be configured and at least 32 characters');
    }
    return secret;
};

export interface AccessTokenPayload {
    sub: string;
    email: string;
    iat: number;
    exp: number;
}

export const signAccessToken = (
    userId: string,
    email: string,
    secret: string = jwtSecret(),
    nowMs: number = Date.now()
): string => {
    const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const iat = Math.floor(nowMs / 1000);
    const payload = base64url(JSON.stringify({
        sub: userId,
        email,
        iat,
        exp: iat + ACCESS_TOKEN_TTL_SECONDS,
    }));
    const signature = crypto
        .createHmac('sha256', secret)
        .update(`${header}.${payload}`)
        .digest('base64url');
    return `${header}.${payload}.${signature}`;
};

export const verifyAccessToken = (
    token: string,
    secret: string = jwtSecret(),
    nowMs: number = Date.now()
): AccessTokenPayload | null => {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    const expected = crypto
        .createHmac('sha256', secret)
        .update(`${header}.${payload}`)
        .digest('base64url');
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return null;
    }
    try {
        const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (!parsed.sub || !parsed.exp || parsed.exp * 1000 <= nowMs) return null;
        return parsed as AccessTokenPayload;
    } catch {
        return null;
    }
};

// Opaque token handed to the client; only the hash ever touches the DB.
export const generateOpaqueToken = (): string =>
    crypto.randomBytes(48).toString('base64url');

export const hashToken = (token: string): string =>
    crypto.createHash('sha256').update(token).digest('hex');

export interface RefreshTokenRecord {
    id: string;
    user_id: string;
    family_id: string;
    expires_at: Date | string;
    revoked_at: Date | string | null;
    replaced_by_id: string | null;
}

export type RefreshDecision =
    | { action: 'rotate' }
    | { action: 'revoke-family'; reason: 'reuse' }
    | { action: 'reject'; reason: 'expired' | 'revoked' | 'unknown' };

// Pure rotation policy, unit-tested without a database.
export const decideRefresh = (
    record: RefreshTokenRecord | null,
    nowMs: number = Date.now()
): RefreshDecision => {
    if (!record) return { action: 'reject', reason: 'unknown' };
    // A token that was already rotated (replaced) or revoked being presented
    // again means it was copied: kill the whole family.
    if (record.replaced_by_id || record.revoked_at) {
        return { action: 'revoke-family', reason: 'reuse' };
    }
    if (new Date(record.expires_at).getTime() <= nowMs) {
        return { action: 'reject', reason: 'expired' };
    }
    return { action: 'rotate' };
};

export interface AuthTokenRecord {
    id: string;
    user_id: string;
    purpose: string;
    expires_at: Date | string;
    used_at: Date | string | null;
}

// Pure single-use/expiry policy for email verification + password reset.
export const isAuthTokenUsable = (
    record: AuthTokenRecord | null,
    purpose: string,
    nowMs: number = Date.now()
): boolean => {
    if (!record) return false;
    if (record.purpose !== purpose) return false;
    if (record.used_at) return false;
    return new Date(record.expires_at).getTime() > nowMs;
};
