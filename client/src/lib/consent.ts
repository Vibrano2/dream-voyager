// Lightweight first-party consent store (not a certified CMP).
// Non-essential analytics must not load until `analytics === true`.
// A Global Privacy Control signal (navigator.globalPrivacyControl)
// auto-rejects non-essential tracking and overrides a stored accept.

export interface ConsentChoice {
    analytics: boolean;
    source: 'banner' | 'gpc';
    decidedAt: string;
}

const KEY = 'dv-consent-v1';
export const CONSENT_EVENT = 'dv-consent-change';

export const hasGpcSignal = (): boolean =>
    typeof navigator !== 'undefined' &&
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

export const getConsent = (): ConsentChoice | null => {
    try {
        const raw = localStorage.getItem(KEY);
        return raw ? (JSON.parse(raw) as ConsentChoice) : null;
    } catch {
        return null;
    }
};

/** Effective choice: GPC always wins over any stored accept. */
export const effectiveConsent = (): ConsentChoice | null => {
    if (hasGpcSignal()) {
        return { analytics: false, source: 'gpc', decidedAt: new Date().toISOString() };
    }
    return getConsent();
};

export const setConsent = (analytics: boolean, source: ConsentChoice['source'] = 'banner'): ConsentChoice => {
    const choice: ConsentChoice = {
        analytics: hasGpcSignal() ? false : analytics,
        source: hasGpcSignal() ? 'gpc' : source,
        decidedAt: new Date().toISOString(),
    };
    try {
        localStorage.setItem(KEY, JSON.stringify(choice));
    } catch {
        /* storage unavailable: choice applies to this page view only */
    }
    window.dispatchEvent(new CustomEvent<ConsentChoice>(CONSENT_EVENT, { detail: choice }));
    return choice;
};
