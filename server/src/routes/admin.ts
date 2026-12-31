import { Router } from 'express';
import { query, queryOne, execute, buildUpdate, normalizeRow, normalizeRows, withTransaction } from '../config/db.js';
import { requireAuth, requireScope } from '../middleware/auth.js';
import {
    mysqlAdminRepo, allocateAdmin, updateAdminScopes, revokeAdmin,
    hasScope, AdminError,
} from '../services/adminScopes.js';
import { isEmail } from '../utils/validate.js';
import { listBookings } from '../services/bookingQueries.js';
import { parsePagination, cleanString, cleanBoolean } from '../utils/validate.js';
import { isCustomPricedBooking } from '../services/bookingRules.js';

const router = Router();

// All routes here need an admin account; each route then names the
// scope it requires (super passes all). Unmapped = super only.
router.use(requireAuth);

// Never expose password_hash (or any future secret column) via the API.
const SAFE_USER_COLUMNS = 'id, email, full_name, phone, role, avatar_url, email_verified_at, created_at, updated_at';
const SETTINGS_BOOLEANS = ['maintenance_mode', 'allow_registration', 'require_email_verification'];
// allow_registration and require_email_verification are enforced in
// auth (see services/siteSettings.ts). maintenance_mode is stored only,
// not enforced yet: it needs a frontend maintenance page plus an admin
// bypass design before it can safely take the site down.

// GET /api/admin/stats - Dashboard overview metrics
router.get('/stats', requireScope('analytics', 'finance'), async (req, res) => {
    try {
        const row = await queryOne(
            `SELECT
                (SELECT COUNT(*) FROM bookings) AS bookings_count,
                (SELECT COUNT(*) FROM profiles) AS users_count,
                (SELECT COUNT(*) FROM packages) AS packages_count,
                (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status = 'SUCCESS') AS revenue`
        );
        res.json({
            stats: {
                totalBookings: Number(row.bookings_count) || 0,
                totalUsers: Number(row.users_count) || 0,
                activePackages: Number(row.packages_count) || 0,
                // Revenue is finance data: analytics-only admins get null.
                totalRevenue: hasScope(req.scopes, 'finance') ? (Number(row.revenue) || 0) : null
            }
        });
    } catch (error: any) {
        console.error('Admin stats error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/admin/bookings - List all bookings
router.get('/bookings', requireScope('bookings'), async (req, res) => {
    try {
        const { limit, offset } = parsePagination(req);
        res.json(await listBookings(null, limit, offset));
    } catch (error: any) {
        console.error('Admin bookings error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT /api/admin/bookings/:id - Update booking status, and set
// total_amount when confirming a custom-priced booking (the admin
// reviewed price replaces the client-supplied estimate).
router.put('/bookings/:id', requireScope('bookings'), async (req, res) => {
    try {
        const { status, total_amount } = req.body ?? {};
        if (status !== undefined &&
            !['PENDING', 'CONFIRMED', 'PAID', 'CANCELLED', 'COMPLETED'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status' });
        }
        if (status === undefined && total_amount === undefined) {
            return res.status(400).json({ error: 'No editable fields provided' });
        }
        const existing = await queryOne(
            'SELECT * FROM bookings WHERE id = ? LIMIT 1', [req.params.id]
        );
        if (!existing) return res.status(404).json({ error: 'Booking not found' });

        const updates: Record<string, any> = {};
        if (status !== undefined) updates.status = status;
        if (total_amount !== undefined) {
            if (typeof total_amount !== 'number' || !Number.isFinite(total_amount) ||
                total_amount <= 0 || total_amount > 100_000_000) {
                return res.status(400).json({ error: 'total_amount must be a positive amount' });
            }
            if (!isCustomPricedBooking(existing)) {
                return res.status(400).json({
                    error: 'Package booking prices come from the package and cannot be changed here',
                });
            }
            if ((status ?? existing.status) !== 'CONFIRMED') {
                return res.status(400).json({
                    error: 'total_amount can only be set when confirming a custom booking',
                });
            }
            updates.total_amount = total_amount;
        }
        // Confirming a legacy 'package' row with no package_id (client
        // priced) reclassifies it as custom so it becomes payable
        // after admin review (see bookingRules.ts).
        if (status === 'CONFIRMED' && existing.booking_type === 'package' && !existing.package_id) {
            updates.booking_type = 'custom';
        }

        const { clause, params } = buildUpdate(updates);
        await execute(`UPDATE bookings SET ${clause} WHERE id = ?`, [...params, req.params.id]);
        const data = await queryOne('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
        res.json(normalizeRow(data));
    } catch (error: any) {
        console.error('Admin booking update error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/admin/users - List all users
router.get('/users', requireScope('users'), async (req, res) => {
    try {
        const { limit, offset } = parsePagination(req);
        const data = await query(
            `SELECT ${SAFE_USER_COLUMNS} FROM profiles
             ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`
        );
        res.json(normalizeRows(data));
    } catch (error: any) {
        console.error('Admin users error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT /api/admin/users/:id - Update user role and/or profile fields.
// A 'users'-scope admin cannot edit admin accounts at all (not even
// name/phone) and cannot promote anyone to admin; admin allocation is
// super-only via Admins. A super demoting the last super is blocked.
router.put('/users/:id', requireScope('users'), async (req, res) => {
    try {
        const { role, full_name, phone } = req.body ?? {};
        const target = await queryOne(
            'SELECT id, role FROM profiles WHERE id = ? LIMIT 1', [req.params.id]
        );
        if (!target) return res.status(404).json({ error: 'User not found' });

        const actorIsSuper = hasScope(req.scopes, 'super');
        if (!actorIsSuper && target.role === 'admin') {
            return res.status(403).json({
                error: 'Only a super admin can edit admin accounts',
            });
        }

        const updates: Record<string, any> = {};
        if (role !== undefined) {
            if (!['admin', 'customer', 'agent'].includes(role)) {
                return res.status(400).json({ error: 'Invalid role' });
            }
            updates.role = role;
        }
        if (!actorIsSuper && updates.role === 'admin') {
            return res.status(403).json({
                error: 'Only a super admin can change admin roles, use Admins',
            });
        }
        if (full_name !== undefined) {
            const cleaned = cleanString(full_name, 120);
            if (!cleaned) return res.status(400).json({ error: 'Invalid full_name' });
            updates.full_name = cleaned;
        }
        if (phone !== undefined) {
            const cleaned = cleanString(phone, 30, false);
            if (cleaned === null) return res.status(400).json({ error: 'Invalid phone' });
            updates.phone = cleaned || null;
        }
        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'No editable fields provided' });
        }

        const demotingAdmin = target.role === 'admin' &&
            updates.role !== undefined && updates.role !== 'admin';
        if (demotingAdmin) {
            // Block demoting the last super (including oneself): the
            // site must always keep at least one super admin.
            try {
                const targetScopes = await query(
                    'SELECT scope FROM admin_scopes WHERE profile_id = ?', [target.id]
                );
                if (targetScopes.some((r: any) => r.scope === 'super')) {
                    const supers = await queryOne(
                        `SELECT COUNT(DISTINCT profile_id) AS n FROM admin_scopes
                         WHERE scope = 'super'`
                    );
                    if ((Number(supers?.n) || 0) <= 1) {
                        return res.status(400).json({
                            error: 'Cannot demote the last super admin',
                        });
                    }
                }
            } catch (error: any) {
                if (error?.code !== 'ER_NO_SUCH_TABLE') throw error;
            }
        }

        const { clause, params } = buildUpdate(updates);
        if (demotingAdmin) {
            // Clear scope rows with the demotion so a later promotion
            // cannot resurrect the old scopes.
            await withTransaction(async (conn) => {
                try {
                    await execute(
                        'DELETE FROM admin_scopes WHERE profile_id = ?', [target.id], conn as any
                    );
                } catch (error: any) {
                    if (error?.code !== 'ER_NO_SUCH_TABLE') throw error;
                }
                await execute(
                    `UPDATE profiles SET ${clause} WHERE id = ?`,
                    [...params, req.params.id], conn as any
                );
            });
        } else {
            await execute(`UPDATE profiles SET ${clause} WHERE id = ?`, [...params, req.params.id]);
        }
        const data = await queryOne(
            `SELECT ${SAFE_USER_COLUMNS} FROM profiles WHERE id = ?`, [req.params.id]
        );
        if (!data) return res.status(404).json({ error: 'User not found' });
        res.json(normalizeRow(data));
    } catch (error: any) {
        console.error('Admin user update error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/admin/settings - Get global settings
router.get('/settings', requireScope('settings'), async (req, res) => {
    try {
        const data = await queryOne('SELECT * FROM settings WHERE id = 1 LIMIT 1');
        if (!data) return res.status(404).json({ error: 'Settings not found' });
        // Settings hold no secrets by design, those live in env only.
        res.json(normalizeRow(data, SETTINGS_BOOLEANS));
    } catch (error: any) {
        console.error('Admin settings error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT /api/admin/settings - Update global settings
router.put('/settings', requireScope('settings'), async (req, res) => {
    try {
        // Allowlist only. Secret keys are deliberately NOT storable here -
        // they belong in env vars and must never be persisted in the DB
        // or returned to a browser.
        const allowedFields = [
            'site_name', 'site_email', 'support_email', 'currency',
            'paystack_public_key', 'maintenance_mode', 'allow_registration',
            'require_email_verification'
        ];
        const updates: Record<string, any> = {};
        for (const field of allowedFields) {
            if (req.body?.[field] === undefined) continue;
            const isBooleanField = SETTINGS_BOOLEANS.includes(field);
            const value = isBooleanField
                ? cleanBoolean(req.body[field])
                : cleanString(req.body[field], 500, false);
            if (value === null) {
                return res.status(400).json({ error: `Invalid value for ${field}` });
            }
            updates[field] = value;
        }
        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'No editable fields provided' });
        }

        const { clause, params } = buildUpdate(updates);
        await execute(`UPDATE settings SET ${clause} WHERE id = 1`, params);
        const data = await queryOne('SELECT * FROM settings WHERE id = 1');
        res.json({ success: true, settings: normalizeRow(data, SETTINGS_BOOLEANS) });
    } catch (error: any) {
        console.error('Admin settings update error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/admin/inquiries - Website leads (corporate/insurance/support)
router.get('/inquiries', requireScope('support'), async (req, res) => {
    try {
        const { limit, offset } = parsePagination(req);
        const where: string[] = [];
        const params: any[] = [];
        if (typeof req.query.status === 'string' && req.query.status) {
            where.push('status = ?');
            params.push(req.query.status);
        }
        if (typeof req.query.type === 'string' && req.query.type) {
            where.push('type = ?');
            params.push(req.query.type);
        }
        const data = await query(
            `SELECT * FROM inquiries ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
             ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`,
            params
        );
        res.json(normalizeRows(data));
    } catch (error: any) {
        console.error('Admin inquiries error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT /api/admin/inquiries/:id - Update inquiry status
router.put('/inquiries/:id', requireScope('support'), async (req, res) => {
    try {
        const { status } = req.body ?? {};
        if (!['NEW', 'CONTACTED', 'CLOSED'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status' });
        }
        await execute('UPDATE inquiries SET status = ? WHERE id = ?', [status, req.params.id]);
        const data = await queryOne('SELECT * FROM inquiries WHERE id = ?', [req.params.id]);
        if (!data) return res.status(404).json({ error: 'Inquiry not found' });
        res.json(normalizeRow(data));
    } catch (error: any) {
        console.error('Admin inquiry update error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});


// --- Multi-admin allocation (super only) ---

const handleAdminError = (res: any, error: any, context: string) => {
    if (error instanceof AdminError) {
        return res.status(error.status).json({ error: error.message });
    }
    console.error(`${context} error:`, error);
    return res.status(500).json({ error: 'Internal server error' });
};

// GET /api/admin/admins - List admins with their scopes
router.get('/admins', requireScope('super'), async (req, res) => {
    try {
        res.json({ admins: await mysqlAdminRepo.listAdmins() });
    } catch (error: any) {
        handleAdminError(res, error, 'List admins');
    }
});

// POST /api/admin/admins - Allocate scopes to an existing account by email
router.post('/admins', requireScope('super'), async (req, res) => {
    try {
        const { email, scopes } = req.body ?? {};
        if (!isEmail(email)) {
            return res.status(400).json({ error: 'Valid email is required' });
        }
        const admin = await allocateAdmin(mysqlAdminRepo, req.user, email, scopes);
        res.status(201).json({ admin });
    } catch (error: any) {
        handleAdminError(res, error, 'Allocate admin');
    }
});

// PUT /api/admin/admins/:id - Replace an admin's scopes
router.put('/admins/:id', requireScope('super'), async (req, res) => {
    try {
        const admin = await updateAdminScopes(
            mysqlAdminRepo, req.user, String(req.params.id), req.body?.scopes
        );
        res.json({ admin });
    } catch (error: any) {
        handleAdminError(res, error, 'Update admin scopes');
    }
});

// DELETE /api/admin/admins/:id - Revoke all scopes, demote to customer
router.delete('/admins/:id', requireScope('super'), async (req, res) => {
    try {
        const revoked = await revokeAdmin(mysqlAdminRepo, req.user, String(req.params.id));
        res.json({ success: true, revoked });
    } catch (error: any) {
        handleAdminError(res, error, 'Revoke admin');
    }
});

export const adminRouter = router;
