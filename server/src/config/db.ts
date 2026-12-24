import mysql, { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

// MySQL is the only datastore (cPanel). The API is the only door to it:
// there is no RLS, so every query in routes/controllers must enforce
// ownership and role itself, exactly as the Supabase-era code did.

const { DB_HOST, DB_USER, DB_PASSWORD, DB_NAME } = process.env;

export const dbConfigured = Boolean(DB_HOST && DB_USER && DB_PASSWORD && DB_NAME);

let pool: Pool | null = null;

const getPool = (): Pool => {
    if (!dbConfigured) {
        throw new Error('Database not configured (DB_HOST/DB_USER/DB_PASSWORD/DB_NAME)');
    }
    if (!pool) {
        pool = mysql.createPool({
            host: DB_HOST,
            port: Number(process.env.DB_PORT) || 3306,
            user: DB_USER,
            password: DB_PASSWORD,
            database: DB_NAME,
            waitForConnections: true,
            connectionLimit: 10,
            // Match the old PostgREST JSON shapes: DECIMAL as number,
            // DATE as 'YYYY-MM-DD', DATETIME read as UTC.
            decimalNumbers: true,
            dateStrings: ['DATE'],
            timezone: 'Z',
        });
    }
    return pool;
};

export type DbExecutor = Pick<Pool, 'execute'> | Pick<PoolConnection, 'execute'>;

// Parameterized queries only — values are never interpolated into SQL.
// (LIMIT/OFFSET are the one exception: mysql2 cannot bind them reliably
// with prepared statements on all MariaDB versions, so callers pass
// integers already clamped by parsePagination.)
export const query = async <T = any>(
    sql: string,
    params: any[] = [],
    executor: DbExecutor = getPool()
): Promise<T[]> => {
    const [rows] = await executor.execute(sql, params);
    return rows as T[];
};

export const queryOne = async <T = any>(
    sql: string,
    params: any[] = [],
    executor: DbExecutor = getPool()
): Promise<T | null> => {
    const rows = await query<T>(sql, params, executor);
    return rows.length > 0 ? rows[0] : null;
};

export const execute = async (
    sql: string,
    params: any[] = [],
    executor: DbExecutor = getPool()
): Promise<ResultSetHeader> => {
    const [result] = await executor.execute(sql, params);
    return result as ResultSetHeader;
};

// Run fn inside a transaction; commit on success, roll back on throw.
export const withTransaction = async <T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> => {
    const conn = await getPool().getConnection();
    try {
        await conn.beginTransaction();
        const result = await fn(conn);
        await conn.commit();
        return result;
    } catch (error) {
        await conn.rollback();
        throw error;
    } finally {
        conn.release();
    }
};

// --- Row shape normalization (MySQL -> old PostgREST JSON) ---

// TINYINT(1) -> boolean, Date -> ISO string, JSON columns arrive parsed.
export const normalizeRow = <T extends Record<string, any>>(
    row: T | null,
    booleanFields: string[] = []
): T | null => {
    if (!row) return null;
    const out: Record<string, any> = { ...row };
    for (const field of booleanFields) {
        if (out[field] !== null && out[field] !== undefined) {
            out[field] = Boolean(out[field]);
        }
    }
    for (const [key, value] of Object.entries(out)) {
        if (value instanceof Date) out[key] = value.toISOString();
    }
    return out as T;
};

export const normalizeRows = <T extends Record<string, any>>(
    rows: T[],
    booleanFields: string[] = []
): T[] => rows.map((row) => normalizeRow(row, booleanFields) as T);

// Build "col = ?" assignments from an allowlisted object. Column names come
// from server-side allowlists only, never from client input.
export const buildUpdate = (updates: Record<string, any>): { clause: string; params: any[] } => {
    const entries = Object.entries(updates);
    return {
        clause: entries.map(([col]) => `\`${col}\` = ?`).join(', '),
        params: entries.map(([, value]) =>
            value !== null && typeof value === 'object' ? JSON.stringify(value) : value
        ),
    };
};

export const buildInsert = (
    table: string,
    values: Record<string, any>
): { sql: string; params: any[] } => {
    const entries = Object.entries(values);
    const cols = entries.map(([col]) => `\`${col}\``).join(', ');
    const marks = entries.map(() => '?').join(', ');
    return {
        sql: `INSERT INTO \`${table}\` (${cols}) VALUES (${marks})`,
        params: entries.map(([, value]) =>
            value !== null && typeof value === 'object' ? JSON.stringify(value) : value
        ),
    };
};

export type { RowDataPacket };
