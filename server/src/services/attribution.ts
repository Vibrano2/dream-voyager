// UTM attribution + phone-marketing consent capture (checklist 23/30).
// Contract with the client: public form payloads may include
// utm_source, utm_medium, utm_campaign, utm_term, utm_content,
// landing_page, referrer (strings, capped) and
// phone_marketing_consent (boolean, default false).
// Invalid/oversized values are dropped to null, never stored raw and
// never a reason to reject an otherwise-valid lead/booking.

export const UTM_FIELDS = [
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
] as const;
export const ATTRIBUTION_FIELDS = [...UTM_FIELDS, 'landing_page', 'referrer'] as const;

const CAPS: Record<string, number> = {
    utm_source: 255, utm_medium: 255, utm_campaign: 255,
    utm_term: 255, utm_content: 255,
    landing_page: 1024, referrer: 1024,
};

export type Attribution = Record<(typeof ATTRIBUTION_FIELDS)[number], string | null>;

const cleanAttributionValue = (value: unknown, maxLength: number): string | null => {
    if (typeof value !== 'string') return null;
    // Strip control characters; attribution is analytics data, not markup.
    const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!cleaned || cleaned.length > maxLength) return null;
    return cleaned;
};

export const parseAttribution = (body: Record<string, unknown> | null | undefined): Attribution => {
    const out = {} as Attribution;
    for (const field of ATTRIBUTION_FIELDS) {
        out[field] = cleanAttributionValue(body?.[field], CAPS[field]);
    }
    return out;
};

export interface PhoneConsent {
    phone_marketing_consent: 0 | 1;
    consent_recorded_at: Date | null;
}

// Only an explicit boolean true is consent. Missing/false/anything else
// (including truthy strings a form might send) records no consent and no
// timestamp. The client must never preselect the checkbox.
export const parsePhoneConsent = (
    body: Record<string, unknown> | null | undefined,
    now: Date = new Date()
): PhoneConsent => {
    const consented = body?.phone_marketing_consent === true;
    return {
        phone_marketing_consent: consented ? 1 : 0,
        consent_recorded_at: consented ? now : null,
    };
};
