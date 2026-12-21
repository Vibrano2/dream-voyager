import { Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';
import supabase from '../config/supabase.js';
import { cleanString, cleanNumber, cleanBoolean, cleanStringArray, parsePagination } from '../utils/validate.js';

// Allowlisted, type-checked package fields — raw bodies never reach the DB.
const sanitizePackage = (body: any): Record<string, any> | null => {
    if (!body || typeof body !== 'object') return null;
    const out: Record<string, any> = {};
    const stringFields: Array<[string, number]> = [
        ['title', 200], ['description', 5000], ['location', 200], ['destination', 200],
        ['duration', 100], ['category', 50], ['image_url', 1000], ['currency', 10],
        ['requirements', 2000], ['processing_time', 100]
    ];
    for (const [field, max] of stringFields) {
        if (body[field] !== undefined) {
            const raw = typeof body[field] === 'number' ? String(body[field]) : body[field];
            const value = cleanString(raw, max, false);
            if (value === null) return null;
            out[field] = value;
        }
    }
    const numberFields: Array<[string, number, number]> = [
        ['price', 0, 100_000_000], ['rating', 0, 5],
        ['max_passengers', 1, 1000], ['success_rate', 0, 100]
    ];
    for (const [field, min, max] of numberFields) {
        if (body[field] !== undefined) {
            const value = cleanNumber(body[field], min, max);
            if (value === null) return null;
            out[field] = field === 'max_passengers' ? Math.round(value) : value;
        }
    }
    for (const field of ['available', 'featured']) {
        if (body[field] !== undefined) {
            const value = cleanBoolean(body[field]);
            if (value === null) return null;
            out[field] = value;
        }
    }
    for (const field of ['inclusions', 'exclusions', 'universities', 'countries']) {
        if (body[field] !== undefined) {
            const value = cleanStringArray(body[field], 50, 300);
            if (value === null) return null;
            out[field] = value;
        }
    }
    // Map frontend 'destination' to database 'location'
    if (out.destination && !out.location) out.location = out.destination;
    delete out.destination;
    return out;
};

// @desc    Get all available packages
export const getPackages = async (req: Request, res: Response) => {
    try {
        const { category, featured, show_hidden } = req.query;

        let query = supabase
            .from('packages')
            .select('*');

        // Hidden/unavailable packages are admin-only, whatever the query says
        if (!(show_hidden === 'true' && req.role === 'admin')) {
            query = query.eq('available', true);
        }

        if (category) {
            query = query.eq('category', category);
        }

        if (featured === 'true') {
            query = query.eq('featured', true);
        }

        const { offset, rangeEnd } = parsePagination(req);
        const { data: packages, error } = await query
            .order('created_at', { ascending: false })
            .range(offset, rangeEnd);

        if (error) {
            console.error('Fetch packages error:', error);
            return res.status(500).json({ error: 'Failed to fetch packages' });
        }

        res.status(200).json({ packages });
    } catch (error: any) {
        console.error('Get packages error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Get a single package by ID
export const getPackageById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data: package_data, error } = await supabase
            .from('packages')
            .select('*')
            .eq('id', id)
            .single();

        if (error || !package_data || (!package_data.available && req.role !== 'admin')) {
            return res.status(404).json({ error: 'Package not found' });
        }

        res.status(200).json({ package: package_data });
    } catch (error: any) {
        console.error('Get package error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Create a new package (admin only)
export const createPackage = async (req: Request, res: Response) => {
    try {
        const packageData = sanitizePackage(req.body);
        if (!packageData || !packageData.title || !packageData.location || packageData.price === undefined) {
            return res.status(400).json({ error: 'Invalid package data (title, location and price are required)' });
        }
        if (packageData.available === undefined) {
            packageData.available = true;
        }

        // Use User Context for RLS (Fixes Service Key missing issue on Prod)
        // We create a new client that "acts as" the user making the request.
        const token = req.headers.authorization?.split(' ')[1];

        // Debugging Env Vars
        const supabaseUrl = process.env.SUPABASE_URL;
        const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY;

        if (!supabaseUrl || !supabaseAnonKey) {
            console.error('[Create Package] CRITICAL: Missing Supabase Env Vars');
            return res.status(500).json({ error: 'Server misconfiguration: Missing API Keys' });
        }

        const userClient = createClient(
            supabaseUrl,
            supabaseAnonKey,
            { global: { headers: { Authorization: `Bearer ${token}` } } }
        );

        const { data: newPackage, error } = await userClient
            .from('packages')
            .insert([packageData])
            .select()
            .single();

        if (error) {
            console.error('[Create Package Error] DB Error:', JSON.stringify(error, null, 2));
            return res.status(500).json({ error: 'Internal server error' });
        }

        res.status(201).json({ package: newPackage, message: 'Package created successfully' });
    } catch (error: any) {
        console.error('Create package error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Update a package (admin only)
export const updatePackage = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const updates = sanitizePackage(req.body);
        if (!updates || Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'No valid fields to update' });
        }

        // Use User Context for RLS
        const token = req.headers.authorization?.split(' ')[1];

        // Debugging Env Vars
        const supabaseUrl = process.env.SUPABASE_URL;
        const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY;

        if (!supabaseUrl || !supabaseAnonKey) {
            console.error('[Update Package] CRITICAL: Missing Supabase Env Vars');
            return res.status(500).json({ error: 'Server misconfiguration: Missing API Keys' });
        }

        const userClient = createClient(
            supabaseUrl,
            supabaseAnonKey,
            { global: { headers: { Authorization: `Bearer ${token}` } } }
        );

        const { data: updatedPackage, error } = await userClient
            .from('packages')
            .update(updates)
            .eq('id', id)
            .select()
            .single();

        if (error) {
            console.error('[Update Package Error] DB Error:', JSON.stringify(error, null, 2));
            return res.status(500).json({ error: 'Internal server error' });
        }

        res.status(200).json({ package: updatedPackage, message: 'Package updated successfully' });
    } catch (error: any) {
        console.error('Update package error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Delete a package (admin only)
export const deletePackage = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { error } = await supabase
            .from('packages')
            .delete()
            .eq('id', id);

        if (error) {
            console.error('Delete package error:', error);
            return res.status(500).json({ error: 'Failed to delete package' });
        }

        res.status(200).json({ message: 'Package deleted successfully' });
    } catch (error: any) {
        console.error('Delete package error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
