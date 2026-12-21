import { Router } from 'express';
import supabase from '../config/supabase.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { parsePagination, cleanString, cleanBoolean } from '../utils/validate.js';

const router = Router();

// Middleware to ensure all routes here are admin-only
router.use(requireAuth, requireRole(['admin']));

// GET /api/admin/stats - Dashboard overview metrics
router.get('/stats', async (req, res) => {
    try {
        const { count: bookingsCount, error: bookingsError } = await supabase
            .from('bookings')
            .select('*', { count: 'exact', head: true });

        const { count: usersCount, error: usersError } = await supabase
            .from('profiles')
            .select('*', { count: 'exact', head: true });

        const { count: packagesCount, error: packagesError } = await supabase
            .from('packages')
            .select('*', { count: 'exact', head: true });

        // Calculate total revenue (sum of payments with status 'success')
        const { data: payments, error: paymentsError } = await supabase
            .from('payments')
            .select('amount')
            .eq('status', 'SUCCESS');

        if (bookingsError || usersError || packagesError || paymentsError) {
            throw new Error('Error fetching stats');
        }

        const totalRevenue = payments?.reduce((sum: number, p: any) => sum + Number(p.amount), 0) || 0;

        res.json({
            stats: {
                totalBookings: bookingsCount || 0,
                totalUsers: usersCount || 0,
                activePackages: packagesCount || 0,
                totalRevenue
            }
        });
    } catch (error: any) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/admin/bookings - List all bookings
router.get('/bookings', async (req, res) => {
    try {
        const { offset, rangeEnd } = parsePagination(req);
        const { data, error } = await supabase
            .from('bookings')
            .select(`
                *,
                profiles:user_id (full_name, email),
                packages:package_id (title)
            `)
            .order('created_at', { ascending: false })
            .range(offset, rangeEnd);

        if (error) throw error;
        res.json(data);
    } catch (error: any) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT /api/admin/bookings/:id - Update booking status
router.put('/bookings/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body ?? {};
        if (!['PENDING', 'CONFIRMED', 'PAID', 'CANCELLED', 'COMPLETED'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status' });
        }

        const { data, error } = await supabase
            .from('bookings')
            .update({ status })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;
        res.json(data);
    } catch (error: any) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/admin/users - List all users
router.get('/users', async (req, res) => {
    try {
        const { offset, rangeEnd } = parsePagination(req);
        const { data, error } = await supabase
            .from('profiles')
            .select('id, email, full_name, phone, role, avatar_url, created_at')
            .order('created_at', { ascending: false })
            .range(offset, rangeEnd);

        if (error) throw error;
        res.json(data);
    } catch (error: any) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT /api/admin/users/:id - Update user role and/or profile fields
router.put('/users/:id', async (req, res) => {
    try {
        const { id } = req.params;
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

        const { data, error } = await supabase
            .from('profiles')
            .update(updates)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        // Keep auth metadata in sync when the role changed (best effort;
        // profiles.role is the source of truth for authorization).
        try {
            if (updates.role) {
                await supabase.auth.admin.updateUserById(id, {
                    user_metadata: { role: updates.role }
                });
            }
        } catch (authError) {
            console.warn('Failed to update auth.users metadata:', authError);
            // Don't fail the request if just metadata update fails, as profile is source of truth for our API
        }

        res.json(data);
    } catch (error: any) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/admin/settings - Get global settings
router.get('/settings', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('settings')
            .select('*')
            .single();

        if (error) throw error;
        // Never return secret values, even to admins. Secrets live in env only.
        const { paystack_secret_key, resend_api_key, ...safeSettings } = data ?? {};
        res.json(safeSettings);
    } catch (error: any) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT /api/admin/settings - Update global settings
router.put('/settings', async (req, res) => {
    try {
        // Allowlist only. Secret keys (paystack_secret_key, resend_api_key)
        // are deliberately NOT storable here — they belong in env vars and
        // must never be persisted in the DB or returned to a browser.
        const allowedFields = [
            'site_name', 'site_email', 'support_email', 'currency',
            'paystack_public_key', 'maintenance_mode', 'allow_registration',
            'require_email_verification'
        ];
        const updates: Record<string, any> = {};
        for (const field of allowedFields) {
            if (req.body?.[field] === undefined) continue;
            const isBooleanField = ['maintenance_mode', 'allow_registration', 'require_email_verification'].includes(field);
            const value = isBooleanField
                ? cleanBoolean(req.body[field])
                : cleanString(req.body[field], 500, false);
            if (value === null) {
                return res.status(400).json({ error: `Invalid value for ${field}` });
            }
            updates[field] = value;
        }

        const { data, error } = await supabase
            .from('settings')
            .update({ ...updates, updated_at: new Date() })
            .eq('id', 1)
            .select()
            .single();

        if (error) throw error;
        res.json({ success: true, settings: data });
    } catch (error: any) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/admin/inquiries - Website leads (corporate/insurance/support)
router.get('/inquiries', async (req, res) => {
    try {
        const { offset, rangeEnd } = parsePagination(req);
        let query = supabase
            .from('inquiries')
            .select('*')
            .order('created_at', { ascending: false })
            .range(offset, rangeEnd);
        if (typeof req.query.status === 'string' && req.query.status) {
            query = query.eq('status', req.query.status);
        }
        if (typeof req.query.type === 'string' && req.query.type) {
            query = query.eq('type', req.query.type);
        }
        const { data, error } = await query;
        if (error) throw error;
        res.json(data);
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
        const { data, error } = await supabase
            .from('inquiries')
            .update({ status })
            .eq('id', req.params.id)
            .select()
            .single();
        if (error) throw error;
        res.json(data);
    } catch (error: any) {
        console.error('Admin inquiry update error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export const adminRouter = router;
