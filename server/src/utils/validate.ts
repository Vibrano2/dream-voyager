import { Request } from 'express';

// Small dependency-free validators. Every route that accepts a body should
// run its fields through these (or an allowlist built on them) instead of
// passing raw client input to the database.

export const isEmail = (value: unknown): value is string =>
    typeof value === 'string' &&
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

// Returns the trimmed string, or null if not a string / too long / empty
// (when required). Pass required=false to allow empty strings.
export const cleanString = (value: unknown, maxLength: number, required = true): string | null => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (trimmed.length > maxLength) return null;
    if (required && trimmed.length === 0) return null;
    return trimmed;
};

export const cleanNumber = (value: unknown, min: number, max: number): number | null => {
    const num = typeof value === 'string' ? Number(value) : value;
    if (typeof num !== 'number' || !Number.isFinite(num) || num < min || num > max) return null;
    return num;
};

export const cleanBoolean = (value: unknown): boolean | null =>
    typeof value === 'boolean' ? value : null;

export const cleanStringArray = (value: unknown, maxItems = 50, maxLength = 200): string[] | null => {
    if (!Array.isArray(value) || value.length > maxItems) return null;
    const out: string[] = [];
    for (const item of value) {
        const cleaned = cleanString(item, maxLength, false);
        if (cleaned === null) return null;
        if (cleaned) out.push(cleaned);
    }
    return out;
};

// limit/offset pagination with sane caps. Defaults keep existing clients
// (which expect a plain array) working.
export const parsePagination = (req: Request, defaultLimit = 100, maxLimit = 500) => {
    const rawLimit = Number(req.query.limit);
    const rawOffset = Number(req.query.offset);
    const limit = Number.isInteger(rawLimit) && rawLimit > 0
        ? Math.min(rawLimit, maxLimit)
        : defaultLimit;
    const offset = Number.isInteger(rawOffset) && rawOffset > 0 ? rawOffset : 0;
    return { limit, offset, rangeEnd: offset + limit - 1 };
};
