import api from './api';

export interface InquiryPayload {
    type: 'corporate' | 'insurance' | 'support' | 'general';
    name: string;
    email: string;
    phone?: string;
    subject?: string;
    message: string;
    details?: Record<string, string>;
}

// Real lead capture: stored server-side and visible in Admin > Inquiries.
export const submitInquiry = async (payload: InquiryPayload): Promise<void> => {
    await api.post('/inquiries', payload);
};

export const subscribeNewsletter = async (email: string): Promise<void> => {
    await api.post('/inquiries/newsletter', { email });
};
