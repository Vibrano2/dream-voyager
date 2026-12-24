// First-touch marketing attribution (UTM + landing page + referrer).
//
// Consent choice (documented): attribution is kept in sessionStorage only
// until the visitor accepts non-essential cookies. On accept it is promoted
// to localStorage so a later visit keeps first-touch attribution; on reject
// or a Global Privacy Control signal any localStorage copy is deleted and
// attribution lives only for the current session. Fields are attached to
// inquiry / newsletter / booking payloads the visitor submits themselves.

import { effectiveConsent } from './consent';

export interface Attribution {
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_term?: string;
    utm_content?: string;
    landing_page?: string;
    referrer?: string;
}

const SESSION_KEY = 'dv-attribution-session';
const LOCAL_KEY = 'dv-attribution-first-touch';
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const;

const read = (storage: Storage, key: string): Attribution | null => {
    try {
        const raw = storage.getItem(key);
        return raw ? (JSON.parse(raw) as Attribution) : null;
    } catch {
        return null;
    }
};

const write = (storage: Storage, key: string, value: Attribution) => {
    try {
        storage.setItem(key, JSON.stringify(value));
    } catch {
        /* storage unavailable */
    }
};

/** Capture first-touch attribution once per session (call on app load). */
export const captureAttribution = (): void => {
    if (read(sessionStorage, SESSION_KEY)) return;
    const params = new URLSearchParams(window.location.search);
    const attribution: Attribution = {
        landing_page: window.location.pathname,
    };
    for (const key of UTM_KEYS) {
        const value = params.get(key);
        if (value) attribution[key] = value.slice(0, 200);
    }
    if (document.referrer) attribution.referrer = document.referrer.slice(0, 500);
    write(sessionStorage, SESSION_KEY, attribution);
    if (effectiveConsent()?.analytics && !read(localStorage, LOCAL_KEY)) {
        write(localStorage, LOCAL_KEY, attribution);
    }
};

/** Promote session attribution to first-touch storage after consent. */
export const promoteAttribution = (): void => {
    const session = read(sessionStorage, SESSION_KEY);
    if (session && !read(localStorage, LOCAL_KEY)) write(localStorage, LOCAL_KEY, session);
};

/** Drop persisted attribution after reject / GPC. */
export const clearPersistedAttribution = (): void => {
    try {
        localStorage.removeItem(LOCAL_KEY);
    } catch {
        /* storage unavailable */
    }
};

/** Attribution fields to attach to a form payload (first-touch wins). */
export const getAttribution = (): Attribution => {
    const persisted = effectiveConsent()?.analytics ? read(localStorage, LOCAL_KEY) : null;
    return persisted ?? read(sessionStorage, SESSION_KEY) ?? {};
};
