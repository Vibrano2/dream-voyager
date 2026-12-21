import { Request, Response, NextFunction } from 'express';
import supabase, { createUserClient, supabaseConfigured } from '../config/supabase.js';

// Extend Express Request interface to include user and role
declare global {
    namespace Express {
        interface Request {
            user?: any;
            role?: string;
            rawBody?: Buffer;
        }
    }
}

const bearerToken = (req: Request): string | undefined =>
    req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice('Bearer '.length)
        : undefined;

// Role comes from the profiles table (never from JWT/user metadata, which the
// user can edit). Fail closed to 'customer' if the profile cannot be read.
const loadRole = async (token: string, userId: string): Promise<string> => {
    try {
        const { data: profile } = await createUserClient(token)
            .from('profiles')
            .select('role')
            .eq('id', userId)
            .single();
        return profile?.role || 'customer';
    } catch {
        return 'customer';
    }
};

// Middleware to check if user is authenticated. Also populates req.role.
export const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
    const token = bearerToken(req);

    if (!token) {
        return res.status(401).json({ error: 'No token provided' });
    }
    if (!supabaseConfigured) {
        return res.status(500).json({ error: 'Server misconfiguration' });
    }

    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error || !user) {
        return res.status(401).json({ error: 'Invalid token' });
    }

    req.user = user;
    req.role = await loadRole(token, user.id);
    next();
};

// Like requireAuth, but anonymous requests pass through (req.user unset).
// Used on public endpoints that reveal more to admins.
export const optionalAuth = async (req: Request, res: Response, next: NextFunction) => {
    const token = bearerToken(req);
    if (token && supabaseConfigured) {
        const { data: { user }, error } = await supabase.auth.getUser(token);
        if (!error && user) {
            req.user = user;
            req.role = await loadRole(token, user.id);
        }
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
