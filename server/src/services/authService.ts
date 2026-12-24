import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { query, queryOne, execute, withTransaction } from '../config/db.js';
import {
    signAccessToken,
    generateOpaqueToken,
    hashToken,
    decideRefresh,
    isAuthTokenUsable,
    ACCESS_TOKEN_TTL_SECONDS,
    REFRESH_TOKEN_TTL_MS,
    EMAIL_TOKEN_TTL_MS,
    RESET_TOKEN_TTL_MS,
    RefreshTokenRecord,
    AuthTokenRecord,
} from './tokens.js';

// Roles are NEVER taken from the client. New accounts are always
// 'customer'; admins are promoted out of band (SQL) by the owner.
export const DEFAULT_ROLE = 'customer';
const BCRYPT_ROUNDS = 12;

export interface UserRow {
    id: string;
    email: string;
    password_hash: string | null;
    full_name: string | null;
    phone: string | null;
    role: string;
    avatar_url: string | null;
    email_verified_at: Date | string | null;
    created_at?: any;
    updated_at?: any;
}

// Repository seam so auth logic is unit-testable without MySQL.
export interface AuthRepo {
    findUserByEmail(email: string): Promise<UserRow | null>;
    findUserById(id: string): Promise<UserRow | null>;
    createUser(user: {
        id: string; email: string; passwordHash: string;
        fullName: string; phone: string | null; role: string;
    }): Promise<void>;
    updatePassword(userId: string, passwordHash: string): Promise<void>;
    markEmailVerified(userId: string): Promise<void>;
    insertRefreshToken(rec: {
        id: string; userId: string; familyId: string;
        tokenHash: string; expiresAt: Date;
    }): Promise<void>;
    findRefreshByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
    markRefreshReplaced(id: string, replacedById: string): Promise<void>;
    revokeRefreshFamily(familyId: string): Promise<void>;
    revokeAllRefreshForUser(userId: string): Promise<void>;
    insertAuthToken(rec: {
        id: string; userId: string; purpose: string;
        tokenHash: string; expiresAt: Date;
    }): Promise<void>;
    findAuthTokenByHash(tokenHash: string): Promise<AuthTokenRecord | null>;
    markAuthTokenUsed(id: string): Promise<void>;
}

const USER_COLUMNS =
    'id, email, password_hash, full_name, phone, role, avatar_url, email_verified_at, created_at, updated_at';

export const mysqlAuthRepo: AuthRepo = {
    findUserByEmail: (email) =>
        queryOne(`SELECT ${USER_COLUMNS} FROM profiles WHERE email = ? LIMIT 1`, [email]),
    findUserById: (id) =>
        queryOne(`SELECT ${USER_COLUMNS} FROM profiles WHERE id = ? LIMIT 1`, [id]),
    createUser: async (user) => {
        await execute(
            `INSERT INTO profiles (id, email, password_hash, full_name, phone, role)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [user.id, user.email, user.passwordHash, user.fullName, user.phone, user.role]
        );
    },
    updatePassword: async (userId, passwordHash) => {
        await execute('UPDATE profiles SET password_hash = ? WHERE id = ?', [passwordHash, userId]);
    },
    markEmailVerified: async (userId) => {
        await execute(
            'UPDATE profiles SET email_verified_at = UTC_TIMESTAMP(3) WHERE id = ? AND email_verified_at IS NULL',
            [userId]
        );
    },
    insertRefreshToken: async (rec) => {
        await execute(
            `INSERT INTO refresh_tokens (id, user_id, family_id, token_hash, expires_at)
             VALUES (?, ?, ?, ?, ?)`,
            [rec.id, rec.userId, rec.familyId, rec.tokenHash, rec.expiresAt]
        );
    },
    findRefreshByHash: (tokenHash) =>
        queryOne(
            'SELECT id, user_id, family_id, expires_at, revoked_at, replaced_by_id FROM refresh_tokens WHERE token_hash = ? LIMIT 1',
            [tokenHash]
        ),
    markRefreshReplaced: async (id, replacedById) => {
        await execute(
            'UPDATE refresh_tokens SET replaced_by_id = ?, revoked_at = UTC_TIMESTAMP(3) WHERE id = ?',
            [replacedById, id]
        );
    },
    revokeRefreshFamily: async (familyId) => {
        await execute(
            'UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP(3) WHERE family_id = ? AND revoked_at IS NULL',
            [familyId]
        );
    },
    revokeAllRefreshForUser: async (userId) => {
        await execute(
            'UPDATE refresh_tokens SET revoked_at = UTC_TIMESTAMP(3) WHERE user_id = ? AND revoked_at IS NULL',
            [userId]
        );
    },
    insertAuthToken: async (rec) => {
        await execute(
            `INSERT INTO auth_tokens (id, user_id, purpose, token_hash, expires_at)
             VALUES (?, ?, ?, ?, ?)`,
            [rec.id, rec.userId, rec.purpose, rec.tokenHash, rec.expiresAt]
        );
    },
    findAuthTokenByHash: (tokenHash) =>
        queryOne(
            'SELECT id, user_id, purpose, expires_at, used_at FROM auth_tokens WHERE token_hash = ? LIMIT 1',
            [tokenHash]
        ),
    markAuthTokenUsed: async (id) => {
        await execute('UPDATE auth_tokens SET used_at = UTC_TIMESTAMP(3) WHERE id = ?', [id]);
    },
};

// What the frontend expects in `session` (same shape Supabase returned).
export interface Session {
    access_token: string;
    refresh_token: string;
    token_type: 'bearer';
    expires_in: number;
    user: { id: string; email: string };
}

export const publicUser = (user: UserRow) => ({
    id: user.id,
    email: user.email,
    role: user.role || DEFAULT_ROLE,
    full_name: user.full_name ?? undefined,
    phone: user.phone ?? undefined,
    avatar_url: user.avatar_url ?? undefined,
});

const issueSession = async (
    repo: AuthRepo,
    user: UserRow,
    familyId: string = crypto.randomUUID()
): Promise<Session> => {
    const refreshToken = generateOpaqueToken();
    await repo.insertRefreshToken({
        id: crypto.randomUUID(),
        userId: user.id,
        familyId,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });
    return {
        access_token: signAccessToken(user.id, user.email),
        refresh_token: refreshToken,
        token_type: 'bearer',
        expires_in: ACCESS_TOKEN_TTL_SECONDS,
        user: { id: user.id, email: user.email },
    };
};

export class AuthError extends Error {
    constructor(public status: number, message: string) {
        super(message);
    }
}

export const signupUser = async (
    repo: AuthRepo,
    input: { email: string; password: string; fullName: string; phone?: string | null }
): Promise<{ user: UserRow; session: Session }> => {
    const email = input.email.toLowerCase();
    const existing = await repo.findUserByEmail(email);
    if (existing) {
        throw new AuthError(400, 'An account with this email already exists');
    }
    const user: UserRow = {
        id: crypto.randomUUID(),
        email,
        password_hash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
        full_name: input.fullName,
        phone: input.phone ?? null,
        role: DEFAULT_ROLE, // never from the client
        avatar_url: null,
        email_verified_at: null,
    };
    try {
        await repo.createUser({
            id: user.id,
            email: user.email,
            passwordHash: user.password_hash as string,
            fullName: input.fullName,
            phone: user.phone,
            role: DEFAULT_ROLE,
        });
    } catch (error: any) {
        // Unique-email race between the check above and the insert.
        if (error?.code === 'ER_DUP_ENTRY') {
            throw new AuthError(400, 'An account with this email already exists');
        }
        throw error;
    }
    return { user, session: await issueSession(repo, user) };
};

export const loginUser = async (
    repo: AuthRepo,
    email: string,
    password: string
): Promise<{ user: UserRow; session: Session }> => {
    const user = await repo.findUserByEmail(email.toLowerCase());
    // Compare against a dummy hash for unknown emails so response timing
    // does not reveal whether the account exists.
    const hash = user?.password_hash ||
        '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv';
    const ok = await bcrypt.compare(password, hash).catch(() => false);
    if (!user || !user.password_hash || !ok) {
        throw new AuthError(401, 'Invalid email or password');
    }
    return { user, session: await issueSession(repo, user) };
};

// Rotate a refresh token. Reuse of an already-rotated/revoked token
// revokes the entire family (theft detection).
export const refreshSession = async (
    repo: AuthRepo,
    refreshToken: string
): Promise<{ user: UserRow; session: Session }> => {
    const record = await repo.findRefreshByHash(hashToken(refreshToken));
    const decision = decideRefresh(record);
    if (decision.action === 'revoke-family' && record) {
        await repo.revokeRefreshFamily(record.family_id);
        throw new AuthError(401, 'Invalid refresh token');
    }
    if (decision.action !== 'rotate' || !record) {
        throw new AuthError(401, 'Invalid refresh token');
    }
    const user = await repo.findUserById(record.user_id);
    if (!user) throw new AuthError(401, 'Invalid refresh token');

    const session = await issueSession(repo, user, record.family_id);
    // issueSession inserted the successor; link the old token to it.
    const successor = await repo.findRefreshByHash(hashToken(session.refresh_token));
    if (successor) await repo.markRefreshReplaced(record.id, successor.id);
    return { user, session };
};

export const logoutSession = async (repo: AuthRepo, refreshToken?: string): Promise<void> => {
    if (!refreshToken) return;
    const record = await repo.findRefreshByHash(hashToken(refreshToken));
    if (record) await repo.revokeRefreshFamily(record.family_id);
};

const issueAuthToken = async (
    repo: AuthRepo,
    userId: string,
    purpose: 'email_verification' | 'password_reset'
): Promise<string> => {
    const token = generateOpaqueToken();
    await repo.insertAuthToken({
        id: crypto.randomUUID(),
        userId,
        purpose,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + (purpose === 'password_reset' ? RESET_TOKEN_TTL_MS : EMAIL_TOKEN_TTL_MS)),
    });
    return token;
};

export const createEmailVerificationToken = (repo: AuthRepo, userId: string) =>
    issueAuthToken(repo, userId, 'email_verification');

export const createPasswordResetToken = (repo: AuthRepo, userId: string) =>
    issueAuthToken(repo, userId, 'password_reset');

export const verifyEmailWithToken = async (repo: AuthRepo, token: string): Promise<void> => {
    const record = await repo.findAuthTokenByHash(hashToken(token));
    if (!isAuthTokenUsable(record, 'email_verification') || !record) {
        throw new AuthError(400, 'Invalid or expired verification token');
    }
    await repo.markAuthTokenUsed(record.id);
    await repo.markEmailVerified(record.user_id);
};

export const resetPasswordWithToken = async (
    repo: AuthRepo,
    token: string,
    newPassword: string
): Promise<void> => {
    const record = await repo.findAuthTokenByHash(hashToken(token));
    if (!isAuthTokenUsable(record, 'password_reset') || !record) {
        throw new AuthError(400, 'Invalid or expired reset token');
    }
    await repo.markAuthTokenUsed(record.id);
    await repo.updatePassword(record.user_id, await bcrypt.hash(newPassword, BCRYPT_ROUNDS));
    // A reset kills every existing session.
    await repo.revokeAllRefreshForUser(record.user_id);
};

// Transactional helper kept for callers that need multi-write atomicity
// alongside auth writes (e.g. future admin operations).
export { withTransaction, query, queryOne, execute };
