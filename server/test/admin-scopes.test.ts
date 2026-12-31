import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    AdminRepo, AdminProfile, AuditEntry, AdminError,
    validateScopes, hasScope, hasAnyScope, effectiveScopes,
    allocateAdmin, updateAdminScopes, revokeAdmin,
} from '../src/services/adminScopes.js';
import { requireScope } from '../src/middleware/auth.js';

// In-memory AdminRepo: exercises allocation logic without MySQL.
const makeRepo = () => {
    const users = new Map<string, { id: string; email: string; role: string; full_name: string | null; phone: string | null }>();
    const scopeRows = new Map<string, string[]>();
    const audit: AuditEntry[] = [];
    const add = (id: string, email: string, role = 'customer', scopes?: string[]) => {
        users.set(id, { id, email, role, full_name: null, phone: null });
        if (scopes) scopeRows.set(id, scopes);
    };
    const repo: AdminRepo = {
        findUserByEmail: async (email) =>
            [...users.values()].find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null,
        findUserById: async (id) => users.get(id) ?? null,
        listAdmins: async (): Promise<AdminProfile[]> =>
            [...users.values()]
                .filter((u) => u.role === 'admin')
                .map((u) => ({
                    id: u.id, email: u.email, full_name: u.full_name, phone: u.phone,
                    role: u.role,
                    scopes: effectiveScopes(u.role, scopeRows.get(u.id) ?? []),
                })),
        applyAllocation: async ({ profileId, role, scopes, audit: entry }) => {
            users.get(profileId)!.role = role;
            scopeRows.set(profileId, [...scopes]);
            audit.push(entry);
        },
    };
    return { repo, users, scopeRows, audit, add };
};

const expectAdminError = async (fn: () => Promise<any>, status: number) => {
    await assert.rejects(fn, (err: any) => err instanceof AdminError && err.status === status);
};

test('validateScopes: allowlist, dedupe, rejects junk/empty', () => {
    assert.deepEqual(validateScopes(['support', 'support', 'bookings']), ['support', 'bookings']);
    assert.equal(validateScopes([]), null);
    assert.equal(validateScopes(['root']), null);
    assert.equal(validateScopes('super'), null);
    assert.equal(validateScopes(undefined), null);
});

test('hasScope: super passes all, others exact, none denied', () => {
    assert.equal(hasScope(['super'], 'finance'), true);
    assert.equal(hasScope(['support'], 'support'), true);
    assert.equal(hasScope(['support'], 'finance'), false);
    assert.equal(hasScope([], 'support'), false);
    assert.equal(hasScope(undefined, 'support'), false);
    assert.equal(hasAnyScope(['analytics'], ['analytics', 'finance']), true);
});

test('effectiveScopes: fail closed, admin without rows has no scopes', () => {
    assert.deepEqual(effectiveScopes('admin', []), []);
    assert.deepEqual(effectiveScopes('admin', ['bogus']), []);
    assert.deepEqual(effectiveScopes('admin', ['support', 'bogus']), ['support']);
    assert.deepEqual(effectiveScopes('customer', ['super']), []);
});

test('requireScope middleware: allow scoped + super, deny others/customer/anon', async () => {
    const run = async (req: any, ...scopes: any[]) => {
        let status = 0; let nexted = false;
        const res: any = { status: (c: number) => { status = c; return { json: () => {} }; } };
        await requireScope(...scopes)(req, res, () => { nexted = true; });
        return { status, nexted };
    };
    assert.deepEqual(await run({ user: {}, role: 'admin', scopes: ['support'] }, 'support'),
        { status: 0, nexted: true });
    assert.deepEqual(await run({ user: {}, role: 'admin', scopes: ['super'] }, 'finance'),
        { status: 0, nexted: true });
    assert.deepEqual(await run({ user: {}, role: 'admin', scopes: ['support'] }, 'finance'),
        { status: 403, nexted: false });
    assert.deepEqual(await run({ user: {}, role: 'customer', scopes: [] }, 'support'),
        { status: 403, nexted: false });
    // No scopes named = super only (deny by default).
    assert.deepEqual(await run({ user: {}, role: 'admin', scopes: ['support'] }),
        { status: 403, nexted: false });
    assert.deepEqual(await run({ role: 'admin', scopes: ['super'] }, 'support'),
        { status: 401, nexted: false });
});

test('allocate: promotes existing account, audit written', async () => {
    const { repo, users, audit, add } = makeRepo();
    add('super1', 'owner@x.com', 'admin', ['super']);
    add('u1', 'help@x.com');
    const admin = await allocateAdmin(repo, { id: 'super1' }, 'HELP@x.com', ['support', 'bookings']);
    assert.equal(users.get('u1')!.role, 'admin');
    assert.deepEqual(admin.scopes, ['support', 'bookings']);
    assert.equal(audit.length, 1);
    assert.equal(audit[0].action, 'admin.allocate');
    assert.equal(audit[0].actorId, 'super1');
    assert.equal(audit[0].targetId, 'u1');
});

test('allocate: unknown email 404 (must sign up first), bad scopes 400', async () => {
    const { repo, add } = makeRepo();
    add('super1', 'owner@x.com', 'admin', ['super']);
    await expectAdminError(() => allocateAdmin(repo, { id: 'super1' }, 'ghost@x.com', ['support']), 404);
    await expectAdminError(() => allocateAdmin(repo, { id: 'super1' }, 'owner@x.com', ['root']), 400);
});

test('update: replace scopes; self-super-removal and last-super guards', async () => {
    const { repo, audit, add } = makeRepo();
    add('super1', 'owner@x.com', 'admin', ['super']);
    add('u1', 'help@x.com', 'admin', ['support']);
    const updated = await updateAdminScopes(repo, { id: 'super1' }, 'u1', ['catalogue', 'analytics']);
    assert.deepEqual(updated.scopes, ['catalogue', 'analytics']);
    assert.equal(audit.at(-1)!.action, 'admin.update_scopes');
    // Cannot strip own super (also last super here).
    await expectAdminError(() => updateAdminScopes(repo, { id: 'super1' }, 'super1', ['support']), 400);
    // Second super exists: stripping the other super is allowed,
    // but then the remaining one is protected as last super.
    add('super2', 'two@x.com', 'admin', ['super']);
    await updateAdminScopes(repo, { id: 'super1' }, 'super2', ['finance']);
    await expectAdminError(() => updateAdminScopes(repo, { id: 'super2' }, 'super1', ['finance']), 400);
    await expectAdminError(() => updateAdminScopes(repo, { id: 'super1' }, 'missing', ['support']), 404);
});

test('revoke: demotes to customer, clears scopes, audit; self + last-super guards', async () => {
    const { repo, users, scopeRows, audit, add } = makeRepo();
    add('super1', 'owner@x.com', 'admin', ['super']);
    add('u1', 'help@x.com', 'admin', ['support']);
    const revoked = await revokeAdmin(repo, { id: 'super1' }, 'u1');
    assert.equal(revoked.email, 'help@x.com');
    assert.equal(users.get('u1')!.role, 'customer');
    assert.deepEqual(scopeRows.get('u1'), []);
    assert.equal(audit.at(-1)!.action, 'admin.revoke');
    await expectAdminError(() => revokeAdmin(repo, { id: 'super1' }, 'super1'), 400);
    // Last super cannot be revoked by... another super does not exist;
    // simulate actor = second super then revoke down to one.
    add('super2', 'two@x.com', 'admin', ['super']);
    await revokeAdmin(repo, { id: 'super1' }, 'super2');
    await expectAdminError(() => revokeAdmin(repo, { id: 'super2' }, 'super1'), 400);
    await expectAdminError(() => revokeAdmin(repo, { id: 'super1' }, 'missing'), 404);
});
