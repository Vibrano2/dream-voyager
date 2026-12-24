import { Request, Response, NextFunction } from 'express';
import { queryOne, dbConfigured } from '../config/db.js';
import { verifyAccessToken } from '../services/tokens.js';
import { loadScopes, hasAnyScope, AdminScope } from '../services/adminScopes.js';

// Extend Express Request interface to include user and role
declare global {
    namespace Express {
        interface Request {
            user?: any;
            role?: string;
            scopes?: AdminScope[];
            rawBody?: Buffer;
        }
    }
}

const bearerToken = (req: Request): string | undefined =>
    req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice('Bearer '.length)
        : undefined;

// Verify the JWT, then load the user + role from the DB. Role NEVER comes
// from the token or client input — profiles.role is the source of truth,
// so a demoted admin loses access immediately.
const authenticate = async (req: Request): Promise<'ok' | 'no-token' | 'invalid' | 'misconfigured'> => {
    const token = bearerToken(req);
    if (!token) return 'no-token';
    if (!dbConfigured) return 'misconfigured';

    const payload = verifyAccessToken(token);
    if (!payload) return 'invalid';

    const user = await queryOne(
        'SELECT id, email, full_name, phone, role, avatar_url FROM profiles WHERE id = ? LIMIT 1',
        [payload.sub]
    );
    if (!user) return 'invalid';

    req.user = user;
    req.role = user.role || 'customer';
    // Scopes from DB per request, never JWT claims: revocation is instant.
    req.scopes = await loadScopes(user.id, user.role || 'customer');
    return 'ok';
};

export const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const result = await authenticate(req);
        if (result === 'no-token') return res.status(401).json({ error: 'No token provided' });
        if (result === 'misconfigured') return res.status(500).json({ error: 'Server misconfiguration' });
        if (result !== 'ok') return res.status(401).json({ error: 'Invalid token' });
        next();
    } catch (error) {
        console.error('Auth middleware error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

// Like requireAuth, but anonymous requests pass through (req.user unset).
// Used on public endpoints that reveal more to admins.
export const optionalAuth = async (req: Request, _res: Response, next: NextFunction) => {
    try {
        await authenticate(req);
    } catch {
        // Public endpoint: a DB hiccup must not break anonymous reads;
        // the handler's own query will surface any real failure.
    }
    next();
};

// Middleware to check specific roles (run after requireAuth)
export const requireRole = (allowedRoles: string[]) => {
    return async (req: Request, res: Response, next: NextFunction) => {
        if (!req.user) {
            return res.status(401).json({ error: 'User not authenticated' });
        }

        const userRole = req.role || 'customer';

        if (!allowedRoles.includes(userRole)) {
            return res.status(403).json({ error: 'Access denied: Insufficient permissions' });
        }

        next();
    };
};

// Scope gate for admin endpoints (run after requireAuth). 'super'
// passes everything. No scopes listed = super only (deny by default
// for unmapped admin routes).
export const requireScope = (...required: AdminScope[]) => {
    return async (req: Request, res: Response, next: NextFunction) => {
        if (!req.user) {
            return res.status(401).json({ error: 'User not authenticated' });
        }
        if (req.role !== 'admin' || !hasAnyScope(req.scopes, required.length ? required : ['super'])) {
            return res.status(403).json({ error: 'Access denied: Insufficient permissions' });
        }
        next();
    };
};
