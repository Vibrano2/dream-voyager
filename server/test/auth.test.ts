import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    AuthRepo, UserRow, signupUser, loginUser, refreshSession, logoutSession,
    createPasswordResetToken, resetPasswordWithToken,
    createEmailVerificationToken, verifyEmailWithToken, AuthError,
} from '../src/services/authService.js';
import {
    signAccessToken, verifyAccessToken, hashToken,
    decideRefresh, isAuthTokenUsable,
} from '../src/services/tokens.js';

// In-memory AuthRepo: exercises the real auth logic without MySQL.
const makeRepo = () => {
    const users = new Map<string, UserRow>();
    const refresh = new Map<string, any>();
    const authTokens = new Map<string, any>();
    const repo: AuthRepo = {
        findUserByEmail: async (email) =>
            [...users.values()].find((u) => u.email === email) ?? null,
        findUserById: async (id) => users.get(id) ?? null,
        createUser: async (u) => {
            if ([...users.values()].some((x) => x.email === u.email)) {
                const err: any = new Error('dup'); err.code = 'ER_DUP_ENTRY'; throw err;
            }
            users.set(u.id, {
                id: u.id, email: u.email, password_hash: u.passwordHash,
                full_name: u.fullName, phone: u.phone, role: u.role,
                avatar_url: null, email_verified_at: null,
            });
        },
        updatePassword: async (id, hash) => { users.get(id)!.password_hash = hash; },
        markEmailVerified: async (id) => { users.get(id)!.email_verified_at = new Date(); },
        insertRefreshToken: async (r) => {
            refresh.set(r.tokenHash, {
                id: r.id, user_id: r.userId, family_id: r.familyId,
                expires_at: r.expiresAt, revoked_at: null, replaced_by_id: null,
            });
        },
        findRefreshByHash: async (h) => refresh.get(h) ?? null,
        markRefreshReplaced: async (id, by) => {
            // Conditional, like the SQL: only if not replaced/revoked.
            for (const r of refresh.values()) {
                if (r.id === id && !r.replaced_by_id && !r.revoked_at) {
                    r.replaced_by_id = by; r.revoked_at = new Date();
                    return true;
                }
            }
            return false;
        },
        revokeRefreshFamily: async (familyId) => {
            for (const r of refresh.values()) {
                if (r.family_id === familyId && !r.revoked_at) r.revoked_at = new Date();
            }
        },
        revokeAllRefreshForUser: async (userId) => {
            for (const r of refresh.values()) {
                if (r.user_id === userId && !r.revoked_at) r.revoked_at = new Date();
            }
        },
        insertAuthToken: async (r) => {
            authTokens.set(r.tokenHash, {
                id: r.id, user_id: r.userId, purpose: r.purpose,
                expires_at: r.expiresAt, used_at: null,
            });
        },
        findAuthTokenByHash: async (h) => authTokens.get(h) ?? null,
        markAuthTokenUsed: async (id) => {
            // Conditional single-use, like the SQL (used_at IS NULL).
            for (const t of authTokens.values()) {
                if (t.id === id && !t.used_at) { t.used_at = new Date(); return true; }
            }
            return false;
        },
    };
    return { repo, users, refresh, authTokens };
};

const signup = (repo: AuthRepo) =>
    signupUser(repo, { email: 'Ada@Example.com', password: 'password123', fullName: 'Ada' });

test('signup forces customer role and stores bcrypt hash, not plaintext', async () => {
    const { repo, users } = makeRepo();
    const { user, session } = await signup(repo);
    assert.equal(user.role, 'customer');
    assert.equal(user.email, 'ada@example.com');
    assert.match(user.password_hash!, /^\$2[aby]\$/);
    assert.equal(users.get(user.id)!.role, 'customer');
    assert.ok(session.access_token && session.refresh_token);
    assert.equal(session.token_type, 'bearer');
});

test('duplicate signup is rejected', async () => {
    const { repo } = makeRepo();
    await signup(repo);
    await assert.rejects(() => signup(repo),
        (e: any) => e instanceof AuthError && e.status === 400);
});

test('login rejects wrong password and unknown email identically', async () => {
    const { repo } = makeRepo();
    await signup(repo);
    await assert.rejects(() => loginUser(repo, 'ada@example.com', 'wrong-password'),
        (e: any) => e.status === 401 && e.message === 'Invalid email or password');
    await assert.rejects(() => loginUser(repo, 'nobody@example.com', 'password123'),
        (e: any) => e.status === 401 && e.message === 'Invalid email or password');
    const { session } = await loginUser(repo, 'ada@example.com', 'password123');
    assert.ok(session.access_token);
});

test('refresh rotates; reuse of the old token revokes the family', async () => {
    const { repo } = makeRepo();
    const { session: first } = await signup(repo);
    const { session: second } = await refreshSession(repo, first.refresh_token);
    assert.notEqual(second.refresh_token, first.refresh_token);
    // Reuse the rotated-away token -> theft detection kills the family,
    // so even the newest token stops working.
    await assert.rejects(() => refreshSession(repo, first.refresh_token),
        (e: any) => e.status === 401);
    await assert.rejects(() => refreshSession(repo, second.refresh_token),
        (e: any) => e.status === 401);
});

test('logout revokes the refresh family', async () => {
    const { repo } = makeRepo();
    const { session } = await signup(repo);
    await logoutSession(repo, session.refresh_token);
    await assert.rejects(() => refreshSession(repo, session.refresh_token),
        (e: any) => e.status === 401);
});

test('password reset token is single-use and kills sessions', async () => {
    const { repo } = makeRepo();
    const { user, session } = await signup(repo);
    const token = await createPasswordResetToken(repo, user.id);
    await resetPasswordWithToken(repo, token, 'newpassword456');
    await assert.rejects(() => resetPasswordWithToken(repo, token, 'anotherpass789'),
        (e: any) => e.status === 400);
    await assert.rejects(() => refreshSession(repo, session.refresh_token),
        (e: any) => e.status === 401);
    await assert.rejects(() => loginUser(repo, 'ada@example.com', 'password123'),
        (e: any) => e.status === 401);
    const { session: relogin } = await loginUser(repo, 'ada@example.com', 'newpassword456');
    assert.ok(relogin.access_token);
});

test('email verification token works once and marks the user verified', async () => {
    const { repo, users } = makeRepo();
    const { user } = await signup(repo);
    const token = await createEmailVerificationToken(repo, user.id);
    await verifyEmailWithToken(repo, token);
    assert.ok(users.get(user.id)!.email_verified_at);
    await assert.rejects(() => verifyEmailWithToken(repo, token),
        (e: any) => e.status === 400);
});

test('access token verifies, expires, and rejects tampering', () => {
    const secret = 'test-secret';
    const token = signAccessToken('user-1', 'a@b.com', secret, 1_000_000);
    assert.equal(verifyAccessToken(token, secret, 1_000_000)?.sub, 'user-1');
    assert.equal(verifyAccessToken(token, secret, 1_000_000 + 16 * 60 * 1000), null);
    assert.equal(verifyAccessToken(token, 'wrong-secret', 1_000_000), null);
    const [h, p] = token.split('.');
    const forgedPayload = Buffer.from(JSON.stringify(
        { sub: 'admin', email: 'a@b.com', exp: 9999999999 })).toString('base64url');
    assert.equal(verifyAccessToken(`${h}.${forgedPayload}.${token.split('.')[2]}`, secret), null);
    assert.ok(p.length > 0);
});

test('refresh/auth-token policies: expiry and purpose checks', () => {
    const now = Date.now();
    const base = {
        id: '1', user_id: 'u', family_id: 'f',
        expires_at: new Date(now + 1000), revoked_at: null, replaced_by_id: null,
    };
    assert.equal(decideRefresh(base, now).action, 'rotate');
    assert.equal(decideRefresh({ ...base, expires_at: new Date(now - 1) }, now).action, 'reject');
    assert.equal(decideRefresh({ ...base, replaced_by_id: '2' }, now).action, 'revoke-family');
    assert.equal(decideRefresh(null, now).action, 'reject');

    const rec = {
        id: '1', user_id: 'u', purpose: 'password_reset',
        expires_at: new Date(now + 1000), used_at: null,
    };
    assert.equal(isAuthTokenUsable(rec, 'password_reset', now), true);
    assert.equal(isAuthTokenUsable(rec, 'email_verification', now), false);
    assert.equal(isAuthTokenUsable({ ...rec, used_at: new Date() }, 'password_reset', now), false);
    assert.equal(isAuthTokenUsable({ ...rec, expires_at: new Date(now - 1) }, 'password_reset', now), false);
    assert.equal(hashToken('x').length, 64);
});

test('login blocked for unverified account when verification is required', async () => {
    const { repo, users } = makeRepo();
    const { user } = await signup(repo);
    await assert.rejects(
        () => loginUser(repo, 'ada@example.com', 'password123', { requireEmailVerification: true }),
        (e: any) => e.status === 403 && e.code === 'EMAIL_VERIFICATION_REQUIRED'
    );
    // Wrong password still gets the generic 401, flag or not.
    await assert.rejects(
        () => loginUser(repo, 'ada@example.com', 'wrong-password', { requireEmailVerification: true }),
        (e: any) => e.status === 401
    );
    users.get(user.id)!.email_verified_at = new Date();
    const { session } = await loginUser(
        repo, 'ada@example.com', 'password123', { requireEmailVerification: true });
    assert.ok(session.access_token);
});
