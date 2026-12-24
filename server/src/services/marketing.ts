import crypto from 'crypto';

// Marketing conversion seams (checklist 26/28/29). There are no Google
// or Meta ad accounts yet, so these are env-gated and honest:
// - Env unset: no-op, debug log, { sent:false, skipped:true }. Nothing
//   is ever fake-sent or reported as delivered.
// - Meta CAPI env set (META_PIXEL_ID + META_CAPI_ACCESS_TOKEN): real
//   server-side event POST with SHA-256-hashed PII.
// - Google Enhanced Conversions: needs a Google Ads account + OAuth /
//   developer token flow that does not exist yet; even with env set it
//   returns sent:false 'not-implemented' rather than pretending.
// Consent Mode v2 defaults are all-denied until the client records a
// consent choice (client owns the banner + tag loading).

type Env = Record<string, string | undefined>;
type FetchFn = typeof fetch;

export interface MarketingResult {
    sent: boolean;
    skipped?: boolean;
    reason?: string;
}

export const sha256Hex = (value: string): string =>
    crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex');

// Meta/Google require normalized (trim/lowercase; phone digits+country)
// values before hashing. Raw PII is never sent.
export const hashEmailForAds = (email?: string | null): string | undefined =>
    email ? sha256Hex(email) : undefined;

export const hashPhoneForAds = (phone?: string | null): string | undefined => {
    if (!phone) return undefined;
    const digits = phone.replace(/\D/g, '');
    return digits ? sha256Hex(digits) : undefined;
};

// Google Consent Mode v2: denied by default (checklist 26). The client
// flips these only after an explicit consent choice.
export const consentModeDefaults = () => ({
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
} as const);

export interface ConversionEvent {
    eventName: string; // e.g. 'Lead', 'Purchase', 'CompleteRegistration'
    email?: string | null;
    phone?: string | null;
    value?: number;
    currency?: string;
    eventId?: string; // dedupe key shared with any browser pixel event
    sourceUrl?: string;
}

export const sendMetaCapiEvent = async (
    event: ConversionEvent,
    env: Env = process.env,
    fetchFn: FetchFn = fetch
): Promise<MarketingResult> => {
    const pixelId = env.META_PIXEL_ID?.trim();
    const accessToken = env.META_CAPI_ACCESS_TOKEN?.trim();
    if (!pixelId || !accessToken) {
        console.debug('[marketing] Meta CAPI not configured (META_PIXEL_ID/META_CAPI_ACCESS_TOKEN unset) — event not sent');
        return { sent: false, skipped: true, reason: 'meta-not-configured' };
    }
    try {
        const payload: Record<string, unknown> = {
            data: [{
                event_name: event.eventName,
                event_time: Math.floor(Date.now() / 1000),
                event_id: event.eventId,
                action_source: 'website',
                event_source_url: event.sourceUrl,
                user_data: {
                    em: hashEmailForAds(event.email) ? [hashEmailForAds(event.email)] : undefined,
                    ph: hashPhoneForAds(event.phone) ? [hashPhoneForAds(event.phone)] : undefined,
                },
                custom_data: event.value !== undefined
                    ? { value: event.value, currency: event.currency || 'NGN' }
                    : undefined,
            }],
        };
        if (env.META_TEST_EVENT_CODE) payload.test_event_code = env.META_TEST_EVENT_CODE;
        const response = await fetchFn(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(accessToken)}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                signal: AbortSignal.timeout(5000),
            }
        );
        return response.ok
            ? { sent: true }
            : { sent: false, reason: `meta-http-${response.status}` };
    } catch {
        return { sent: false, reason: 'meta-unreachable' };
    }
};

export const sendGoogleEnhancedConversion = async (
    _event: ConversionEvent,
    env: Env = process.env,
    _fetchFn: FetchFn = fetch
): Promise<MarketingResult> => {
    const configured = Boolean(
        env.GOOGLE_ADS_CUSTOMER_ID?.trim() &&
        env.GOOGLE_ADS_CONVERSION_ACTION_ID?.trim() &&
        env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim()
    );
    if (!configured) {
        console.debug('[marketing] Google Enhanced Conversions not configured (GOOGLE_ADS_* unset) — event not sent');
        return { sent: false, skipped: true, reason: 'google-not-configured' };
    }
    // Env present but the Ads API OAuth flow is not built; say so.
    console.warn('[marketing] GOOGLE_ADS_* set but Enhanced Conversions upload is not implemented yet — event not sent');
    return { sent: false, reason: 'google-not-implemented' };
};
