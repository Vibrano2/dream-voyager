import { queryOne } from '../config/db.js';

// Site settings flags (settings row id=1, edited by settings-scope
// admins). Enforced flags: allow_registration, require_email_verification.
// maintenance_mode is stored but deliberately NOT enforced yet: taking
// the whole API down needs a frontend maintenance page and an admin
// bypass design first, so flipping it today changes nothing user-facing.

export interface SiteSettings {
    allow_registration: boolean;
    require_email_verification: boolean;
    maintenance_mode: boolean;
}

// Defaults when the row/table is absent (fresh DB, migration pending):
// registration open, verification not required, so a missing settings
// row never locks everyone out. A present row is authoritative.
export const DEFAULT_SITE_SETTINGS: SiteSettings = {
    allow_registration: true,
    require_email_verification: false,
    maintenance_mode: false,
};

const toBoolean = (value: any, fallback: boolean): boolean => {
    if (value === null || value === undefined) return fallback;
    return Boolean(Number(value)) || value === true;
};

export const parseSiteSettings = (row: any): SiteSettings => {
    if (!row) return { ...DEFAULT_SITE_SETTINGS };
    return {
        allow_registration: toBoolean(row.allow_registration, DEFAULT_SITE_SETTINGS.allow_registration),
        require_email_verification: toBoolean(
            row.require_email_verification, DEFAULT_SITE_SETTINGS.require_email_verification),
        maintenance_mode: toBoolean(row.maintenance_mode, DEFAULT_SITE_SETTINGS.maintenance_mode),
    };
};

export const loadSiteSettings = async (): Promise<SiteSettings> => {
    try {
        const row = await queryOne(
            'SELECT allow_registration, require_email_verification, maintenance_mode FROM settings WHERE id = 1 LIMIT 1'
        );
        return parseSiteSettings(row);
    } catch (error: any) {
        if (error?.code === 'ER_NO_SUCH_TABLE' || error?.code === 'ER_BAD_FIELD_ERROR') {
            return { ...DEFAULT_SITE_SETTINGS };
        }
        throw error;
    }
};
