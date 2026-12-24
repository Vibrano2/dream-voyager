import { Router } from 'express';
import { query, queryOne, execute, buildUpdate, normalizeRow, normalizeRows } from '../config/db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { listBookings } from '../services/bookingQueries.js';
import { parsePagination, cleanString, cleanBoolean } from '../utils/validate.js';

const router = Router();

// Middleware to ensure all routes here are admin-only
router.use(requireAuth, requireRole(['admin']));

// Never expose password_hash (or any future secret column) via the API.
const SAFE_USER_COLUMNS = 'id, email, full_name, phone, role, avatar_url, email_verified_at, created_at, updated_at';
const SETTINGS_BOOLEANS = ['maintenance_mode', 'allow_registration', 'require_email_verification'];

// GET /api/admin/stats - Dashboard overview metrics
router.get('/stats', async (req, res) => {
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
                totalRevenue: Number(row.revenue) || 0
            }
        });
    } catch (error: any) {
        console.error('Admin stats error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/admin/bookings - List all bookings
router.get('/bookings', async (req, res) => {
    try {
        const { limit, offset } = parsePagination(req);
        res.json(await listBookings(null, limit, offset));
    } catch (error: any) {
        console.error('Admin bookings error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT /api/admin/bookings/:id - Update booking status
router.put('/bookings/:id', async (req, res) => {
    try {
        const { status } = req.body ?? {};
        if (!['PENDING', 'CONFIRMED', 'PAID', 'CANCELLED', 'COMPLETED'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status' });
        }
        await execute('UPDATE bookings SET status = ? WHERE id = ?', [status, req.params.id]);
        const data = await queryOne('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
        if (!data) return res.status(404).json({ error: 'Booking not found' });
        res.json(normalizeRow(data));
    } catch (error: any) {
        console.error('Admin booking update error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/admin/users - List all users
router.get('/users', async (req, res) => {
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

// PUT /api/admin/users/:id - Update user role and/or profile fields
router.put('/users/:id', async (req, res) => {
    try {
        const { role, full_name, phone } = req.body ?? {};

        const updates: Record<string, any> = {};
        if (role !== undefined) {
            if (!['admin', 'customer', 'agent'].includes(role)) {
                return res.status(400).json({ error: 'Invalid role' });
            }
            updates.role = role;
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

        const { clause, params } = buildUpdate(updates);
        await execute(`UPDATE profiles SET ${clause} WHERE id = ?`, [...params, req.params.id]);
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
router.get('/settings', async (req, res) => {
    try {
        const data = await queryOne('SELECT * FROM settings WHERE id = 1 LIMIT 1');
        if (!data) return res.status(404).json({ error: 'Settings not found' });
        // Settings hold no secrets by design — those live in env only.
        res.json(normalizeRow(data, SETTINGS_BOOLEANS));
    } catch (error: any) {
        console.error('Admin settings error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT /api/admin/settings - Update global settings
router.put('/settings', async (req, res) => {
    try {
        // Allowlist only. Secret keys are deliberately NOT storable here —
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
router.get('/inquiries', async (req, res) => {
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
router.put('/inquiries/:id', async (req, res) => {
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

export const adminRouter = router;
