import express, { Request, Response } from 'express';
import supabase from '../config/supabase.js';
import { isEmail, cleanString } from '../utils/validate.js';
import { sendInquiryNotification } from '../services/emailService.js';

const router = express.Router();

const INQUIRY_TYPES = ['corporate', 'insurance', 'support', 'general'];

/**
 * POST /api/inquiries
 * Public lead capture for corporate / insurance / support forms.
 * Stored in the inquiries table (admin-readable) and emailed to the team
 * when SUPPORT_EMAIL + Resend are configured. A filled honeypot field
 * ("website") is silently accepted and dropped (bot trap).
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const body = req.body ?? {};

        if (typeof body.website === 'string' && body.website.trim()) {
            return res.status(201).json({ success: true, message: 'Inquiry received' });
        }

        const type = INQUIRY_TYPES.includes(body.type) ? body.type : 'general';
        const name = cleanString(body.name, 120);
        const email = body.email;
        const phone = body.phone === undefined ? null : cleanString(body.phone, 30, false);
        const subject = body.subject === undefined ? null : cleanString(body.subject, 200, false);
        const message = cleanString(body.message, 5000);

        if (!name || !isEmail(email) || !message || phone === null || subject === null) {
            return res.status(400).json({ error: 'Please provide your name, a valid email, and a message' });
        }

        // Optional structured extras (company, destination, dates, etc.)
        let details: Record<string, string> = {};
        if (body.details !== undefined) {
            if (!body.details || typeof body.details !== 'object' || Array.isArray(body.details)) {
                return res.status(400).json({ error: 'Invalid details' });
            }
            for (const [key, value] of Object.entries(body.details).slice(0, 20)) {
                const cleaned = cleanString(value, 500, false);
                if (cleaned === null || key.length > 50) {
                    return res.status(400).json({ error: 'Invalid details' });
                }
                if (cleaned) details[key] = cleaned;
            }
        }

        const { data: inquiry, error } = await supabase
            .from('inquiries')
            .insert([{
                type,
                name,
                email,
                phone: phone || null,
                subject: subject || null,
                message,
                details,
                status: 'NEW'
            }])
            .select('id')
            .single();

        if (error) {
            console.error('Inquiry insert failed:', error);
            return res.status(500).json({ error: 'Failed to submit inquiry. Please try again or contact us by phone.' });
        }

        // Best-effort team notification; the stored row is the source of truth.
        sendInquiryNotification({ type, name, email, phone, subject, message, details })
            .catch((err) => console.error('Inquiry notification failed:', err));

        res.status(201).json({ success: true, id: inquiry.id, message: 'Inquiry received' });
    } catch (error) {
        console.error('Inquiry error:', error);
        res.status(500).json({ error: 'Failed to submit inquiry' });
    }
});

/**
 * POST /api/inquiries/newsletter
 * Newsletter signup. Duplicate emails are a quiet success (no enumeration).
 */
router.post('/newsletter', async (req: Request, res: Response) => {
    try {
        const body = req.body ?? {};
        if (typeof body.website === 'string' && body.website.trim()) {
            return res.status(201).json({ success: true, message: 'Subscribed' });
        }
        if (!isEmail(body.email)) {
            return res.status(400).json({ error: 'Please provide a valid email' });
        }

        const { error } = await supabase
            .from('newsletter_subscribers')
            .upsert([{ email: body.email.toLowerCase() }], { onConflict: 'email', ignoreDuplicates: true });

        if (error) {
            console.error('Newsletter insert failed:', error);
            return res.status(500).json({ error: 'Failed to subscribe. Please try again.' });
        }

        res.status(201).json({ success: true, message: 'Subscribed' });
    } catch (error) {
        console.error('Newsletter error:', error);
        res.status(500).json({ error: 'Failed to subscribe' });
    }
});

export default router;
