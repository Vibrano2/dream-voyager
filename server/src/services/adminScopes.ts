import crypto from 'crypto';
import { query, queryOne, execute, withTransaction, DbExecutor } from '../config/db.js';

// Multi-admin scoped roles. profiles.role stays the coarse gate
// ('admin' | 'customer' | 'agent'); admin_scopes rows refine what an
// admin may do. 'super' passes every scope check. Scopes are loaded
// from the DB on every request (middleware/auth.ts), never from JWT
// claims, so revocation takes effect immediately.

export const ADMIN_SCOPES = [
    'super',     // full access, incl. allocating other admins
    'support',   // inquiries inbox
    'catalogue', // packages + blogs
    'bookings',  // view/manage bookings + deliveries
    'finance',   // payments / revenue view
    'users',     // user management (not admin allocation)
    'settings',  // site settings
    'analytics', // dashboard stats, read-only
] as const;

export type AdminScope = typeof ADMIN_SCOPES[number];

export const isAdminScope = (value: unknown): value is AdminScope =>
    typeof value === 'string' && (ADMIN_SCOPES as readonly string[]).includes(value);

// Validate a client-supplied scopes array: allowlist only, deduped.
// Returns null on any invalid entry (never silently drops a typo'd
// scope, the caller must fix it).
export const validateScopes = (input: unknown): AdminScope[] | null => {
    if (!Array.isArray(input) || input.length === 0) return null;
    const out: AdminScope[] = [];
    for (const entry of input) {
        if (!isAdminScope(entry)) return null;
        if (!out.includes(entry)) out.push(entry);
    }
    return out;
};

export const hasScope = (
    scopes: readonly string[] | undefined,
    required: AdminScope
): boolean => !!scopes && (scopes.includes('super') || scopes.includes(required));

export const hasAnyScope = (
    scopes: readonly string[] | undefined,
    required: readonly AdminScope[]
): boolean => required.some((scope) => hasScope(scopes, scope));

// Effective scopes for a profile. Fail closed: an admin with zero
// admin_scopes rows has NO scopes (not super). The migration grants
// pre-existing admins an explicit 'super' row; anyone promoted without
// allocation gets no admin access until a super allocates scopes.
export const effectiveScopes = (role: string, rows: readonly string[]): AdminScope[] => {
    if (role !== 'admin') return [];
    return rows.filter(isAdminScope);
};

export class AdminError extends Error {
    status: number;
    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

export interface AdminProfile {
    id: string;
    email: string;
    full_name: string | null;
    phone: string | null;
    role: string;
    scopes: AdminScope[];
}

export interface AuditEntry {
    actorId: string;
    action: string;
    targetId: string | null;
    details: Record<string, any>;
}

// Repository seam (same pattern as authService) so allocation logic is
// unit-testable with an in-memory fake, no MySQL needed.
export interface AdminRepo {
    findUserByEmail(email: string): Promise<{ id: string; email: string; role: string } | null>;
    findUserById(id: string): Promise<{ id: string; email: string; role: string } | null>;
    listAdmins(): Promise<AdminProfile[]>;
    // Replace a profile's scopes + role and write the audit entry,
    // atomically where the backend supports it.
    applyAllocation(args: {
        profileId: string;
        role: 'admin' | 'customer';
        scopes: AdminScope[];
        grantedBy: string;
        audit: AuditEntry;
    }): Promise<void>;
}

const SAFE_COLUMNS = 'id, email, full_name, phone, role';

export const mysqlAdminRepo: AdminRepo = {
    findUserByEmail: async (email) =>
        queryOne(
            'SELECT id, email, role FROM profiles WHERE LOWER(email) = LOWER(?) LIMIT 1',
            [email]
        ),
    findUserById: async (id) =>
        queryOne('SELECT id, email, role FROM profiles WHERE id = ? LIMIT 1', [id]),
    listAdmins: async () => {
        const profiles = await query(
            `SELECT ${SAFE_COLUMNS} FROM profiles WHERE role = 'admin' ORDER BY created_at ASC`
        );
        if (profiles.length === 0) return [];
        let rows: any[] = [];
        try {
            rows = await query(
                `SELECT profile_id, scope FROM admin_scopes
                 WHERE profile_id IN (${profiles.map(() => '?').join(',')})`,
                profiles.map((p: any) => p.id)
            );
        } catch (error: any) {
            // Migration not run yet: fail closed, no scopes for anyone.
            if (error?.code !== 'ER_NO_SUCH_TABLE') throw error;
        }
        const byProfile = new Map<string, string[]>();
        for (const row of rows) {
            const list = byProfile.get(row.profile_id) ?? [];
            list.push(row.scope);
            byProfile.set(row.profile_id, list);
        }
        return profiles.map((p: any) => ({
            id: p.id,
            email: p.email,
            full_name: p.full_name ?? null,
            phone: p.phone ?? null,
            role: p.role,
            scopes: effectiveScopes(p.role, byProfile.get(p.id) ?? []),
        }));
    },
    applyAllocation: async ({ profileId, role, scopes, grantedBy, audit }) => {
        await withTransaction(async (conn) => {
            const exec = conn as unknown as DbExecutor;
            await execute('DELETE FROM admin_scopes WHERE profile_id = ?', [profileId], exec);
            for (const scope of scopes) {
                await execute(
                    'INSERT INTO admin_scopes (profile_id, scope, granted_by) VALUES (?, ?, ?)',
                    [profileId, scope, grantedBy],
                    exec
                );
            }
            await execute('UPDATE profiles SET role = ? WHERE id = ?', [role, profileId], exec);
            await execute(
                'INSERT INTO audit_log (id, actor_id, action, target_id, details) VALUES (?, ?, ?, ?, ?)',
                [crypto.randomUUID(), audit.actorId, audit.action, audit.targetId,
                 JSON.stringify(audit.details)],
                exec
            );
        });
    },
};

// Load effective scopes for one profile (per request, from DB).
export const loadScopes = async (profileId: string, role: string): Promise<AdminScope[]> => {
    if (role !== 'admin') return [];
    try {
        const rows = await query(
            'SELECT scope FROM admin_scopes WHERE profile_id = ?',
            [profileId]
        );
        return effectiveScopes(role, rows.map((r: any) => r.scope));
    } catch (error: any) {
        // Migration not run yet on this DB: fail closed with no scopes
        // rather than granting super to every admin account.
        if (error?.code === 'ER_NO_SUCH_TABLE') return [];
        throw error;
    }
};

const countSupers = (admins: AdminProfile[]): number =>
    admins.filter((a) => a.scopes.includes('super')).length;

// POST /api/admin/admins, allocate scopes to an existing account.
export const allocateAdmin = async (
    repo: AdminRepo,
    actor: { id: string },
    email: string,
    scopesInput: unknown
): Promise<AdminProfile> => {
    const scopes = validateScopes(scopesInput);
    if (!scopes) {
        throw new AdminError(400, `scopes must be a non-empty array of: ${ADMIN_SCOPES.join(', ')}`);
    }
    const target = await repo.findUserByEmail(email);
    if (!target) {
        // No fake invite emails: the account must exist first.
        throw new AdminError(404, 'No account with that email, they must sign up first, then allocate scopes');
    }
    await repo.applyAllocation({
        profileId: target.id,
        role: 'admin',
        scopes,
        grantedBy: actor.id,
        audit: {
            actorId: actor.id,
            action: 'admin.allocate',
            targetId: target.id,
            details: { email: target.email, scopes, previous_role: target.role },
        },
    });
    const admins = await repo.listAdmins();
    return admins.find((a) => a.id === target.id) as AdminProfile;
};

// PUT /api/admin/admins/:id, replace an admin's scopes.
export const updateAdminScopes = async (
    repo: AdminRepo,
    actor: { id: string },
    targetId: string,
    scopesInput: unknown
): Promise<AdminProfile> => {
    const scopes = validateScopes(scopesInput);
    if (!scopes) {
        throw new AdminError(400, `scopes must be a non-empty array of: ${ADMIN_SCOPES.join(', ')} (use DELETE to revoke all)`);
    }
    const admins = await repo.listAdmins();
    const target = admins.find((a) => a.id === targetId);
    if (!target) throw new AdminError(404, 'Admin not found');

    const removesSuper = target.scopes.includes('super') && !scopes.includes('super');
    if (removesSuper && target.id === actor.id) {
        throw new AdminError(400, 'You cannot remove your own super scope');
    }
    if (removesSuper && countSupers(admins) <= 1) {
        throw new AdminError(400, 'Cannot remove the last super admin');
    }

    await repo.applyAllocation({
        profileId: target.id,
        role: 'admin',
        scopes,
        grantedBy: actor.id,
        audit: {
            actorId: actor.id,
            action: 'admin.update_scopes',
            targetId: target.id,
            details: { email: target.email, scopes, previous_scopes: target.scopes },
        },
    });
    const updated = await repo.listAdmins();
    return updated.find((a) => a.id === target.id) as AdminProfile;
};

// DELETE /api/admin/admins/:id, revoke all scopes, demote to customer.
export const revokeAdmin = async (
    repo: AdminRepo,
    actor: { id: string },
    targetId: string
): Promise<{ id: string; email: string }> => {
    if (targetId === actor.id) {
        throw new AdminError(400, 'You cannot revoke your own admin access');
    }
    const admins = await repo.listAdmins();
    const target = admins.find((a) => a.id === targetId);
    if (!target) throw new AdminError(404, 'Admin not found');
    if (target.scopes.includes('super') && countSupers(admins) <= 1) {
        throw new AdminError(400, 'Cannot remove the last super admin');
    }

    await repo.applyAllocation({
        profileId: target.id,
        role: 'customer',
        scopes: [],
        grantedBy: actor.id,
        audit: {
            actorId: actor.id,
            action: 'admin.revoke',
            targetId: target.id,
            details: { email: target.email, previous_scopes: target.scopes },
        },
    });
    return { id: target.id, email: target.email };
};
