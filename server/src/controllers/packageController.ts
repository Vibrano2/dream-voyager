import { Request, Response } from 'express';
import { hasScope } from '../services/adminScopes.js';
import crypto from 'crypto';
import { query, queryOne, execute, normalizeRow, normalizeRows, buildUpdate, buildInsert } from '../config/db.js';
import { cleanString, cleanNumber, cleanBoolean, cleanStringArray, parsePagination } from '../utils/validate.js';

const PACKAGE_BOOLEANS = ['available', 'featured'];
const normalizePackage = (row: any) => normalizeRow(row, PACKAGE_BOOLEANS);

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
        const where: string[] = [];
        const params: any[] = [];

        // Hidden/unavailable packages are admin-only, whatever the query says
        if (!(show_hidden === 'true' && hasScope(req.scopes, 'catalogue'))) {
            where.push('available = 1');
        }
        if (category) {
            where.push('category = ?');
            params.push(category);
        }
        if (featured === 'true') {
            where.push('featured = 1');
        }

        const { limit, offset } = parsePagination(req);
        const packages = await query(
            `SELECT * FROM packages ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
             ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`,
            params
        );
        res.status(200).json({ packages: normalizeRows(packages, PACKAGE_BOOLEANS) });
    } catch (error: any) {
        console.error('Get packages error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Get a single package by ID
export const getPackageById = async (req: Request, res: Response) => {
    try {
        const pkg = await queryOne('SELECT * FROM packages WHERE id = ? LIMIT 1', [req.params.id]);
        if (!pkg || (!pkg.available && !hasScope(req.scopes, 'catalogue'))) {
            return res.status(404).json({ error: 'Package not found' });
        }
        res.status(200).json({ package: normalizePackage(pkg) });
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
        if (packageData.available === undefined) packageData.available = true;
        packageData.id = crypto.randomUUID();
        if (!packageData.duration) packageData.duration = '';

        const { sql, params } = buildInsert('packages', packageData);
        await execute(sql, params);
        const newPackage = await queryOne('SELECT * FROM packages WHERE id = ?', [packageData.id]);
        res.status(201).json({ package: normalizePackage(newPackage), message: 'Package created successfully' });
    } catch (error: any) {
        console.error('Create package error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Update a package (admin only)
export const updatePackage = async (req: Request, res: Response) => {
    try {
        const updates = sanitizePackage(req.body);
        if (!updates || Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'No valid fields to update' });
        }
        const { clause, params } = buildUpdate(updates);
        const result = await execute(
            `UPDATE packages SET ${clause} WHERE id = ?`, [...params, req.params.id]
        );
        if (result.affectedRows === 0) {
            const exists = await queryOne('SELECT id FROM packages WHERE id = ?', [req.params.id]);
            if (!exists) return res.status(404).json({ error: 'Package not found' });
        }
        const updated = await queryOne('SELECT * FROM packages WHERE id = ?', [req.params.id]);
        res.status(200).json({ package: normalizePackage(updated), message: 'Package updated successfully' });
    } catch (error: any) {
        console.error('Update package error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Delete a package (admin only)
export const deletePackage = async (req: Request, res: Response) => {
    try {
        await execute('DELETE FROM packages WHERE id = ?', [req.params.id]);
        res.status(200).json({ message: 'Package deleted successfully' });
    } catch (error: any) {
        console.error('Delete package error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
