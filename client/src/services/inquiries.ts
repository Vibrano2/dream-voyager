import api from './api';
import { getAttribution, type Attribution } from '../lib/attribution';

export interface InquiryPayload extends Attribution {
    type: 'corporate' | 'insurance' | 'support' | 'general';
    name: string;
    email: string;
    phone?: string;
    subject?: string;
    message: string;
    details?: Record<string, string>;
    /** Explicit optional consent to phone/WhatsApp marketing (default false). */
    phone_marketing_consent?: boolean;
    /** Cloudflare Turnstile token, only when the widget is configured. */
    turnstile_token?: string;
}

// Real lead capture: stored server-side and visible in Admin > Inquiries.
// First-touch UTM attribution is attached automatically.
export const submitInquiry = async (payload: InquiryPayload): Promise<void> => {
    await api.post('/inquiries', { ...getAttribution(), ...payload });
};

export const subscribeNewsletter = async (
    email: string,
    opts: { turnstile_token?: string } = {},
): Promise<void> => {
    await api.post('/inquiries/newsletter', { email, ...getAttribution(), ...opts });
};
