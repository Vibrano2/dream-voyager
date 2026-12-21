import express, { Request, Response } from 'express';
import crypto from 'crypto';
import { requireAuth } from '../middleware/auth.js';
import { initializePayment, verifyPayment, generatePaymentReference, ngnToKobo } from '../services/paystack.js';
import supabase from '../config/supabase.js';
import { sendBookingConfirmation } from '../services/emailService.js';
import { bookingPayableError } from '../services/bookingRules.js';
import { parsePagination } from '../utils/validate.js';

const router = express.Router();

/**
 * Settle a payment that Paystack reports as successful.
 * The amount/currency actually paid must match the booking total exactly;
 * anything else is recorded as FAILED and the booking is left untouched.
 * Idempotent: an already-SUCCESS payment is returned without re-emailing.
 */
const settleSuccessfulPayment = async (payment: any, paystackData: any, notifyEmail?: string) => {
    if (payment.status === 'SUCCESS') {
        return { ok: true, alreadySettled: true };
    }

    const { data: booking } = await supabase
        .from('bookings')
        .select('*, packages:package_id(title), profiles:user_id(email)')
        .eq('id', payment.booking_id)
        .single();

    if (!booking) return { ok: false, error: 'Booking not found for payment' };

    const expectedKobo = ngnToKobo(Number(booking.total_amount));
    const paidKobo = Number(paystackData.amount);
    const currencyOk = !paystackData.currency || paystackData.currency === 'NGN';

    if (paystackData.status !== 'success' || paidKobo !== expectedKobo || !currencyOk) {
        await supabase
            .from('payments')
            .update({ status: 'FAILED', metadata: paystackData })
            .eq('id', payment.id);
        console.error(
            `[Payments] Amount/status mismatch for ${payment.payment_reference}: ` +
            `paid ${paidKobo} kobo (${paystackData.currency}, ${paystackData.status}), expected ${expectedKobo} kobo`
        );
        return { ok: false, error: 'Payment amount does not match booking total' };
    }

    const { error: paymentError } = await supabase
        .from('payments')
        .update({ status: 'SUCCESS', metadata: paystackData })
        .eq('id', payment.id);
    if (paymentError) return { ok: false, error: 'Failed to update payment status' };

    if (booking.status !== 'PAID') {
        await supabase
            .from('bookings')
            .update({ status: 'PAID' })
            .eq('id', booking.id);

        const email = notifyEmail || booking.profiles?.email;
        if (email) {
            await sendBookingConfirmation(email, {
                id: booking.id,
                booking_reference: booking.booking_reference,
                package_title: booking.packages?.title,
                travel_date: booking.travel_date ? new Date(booking.travel_date).toDateString() : undefined,
                passengers: booking.passengers,
                total_amount: booking.total_amount,
                paid: true
            });
        }
    }

    return { ok: true, alreadySettled: false };
};

/**
 * POST /api/payments/initialize
 * Initialize a payment for a booking. Amount is always the booking total
 * from the database — any client-supplied amount is ignored.
 */
router.post('/initialize', requireAuth, async (req: Request, res: Response) => {
    try {
        const { booking_id } = req.body ?? {};

        if (!booking_id) {
            return res.status(400).json({ error: 'booking_id is required' });
        }

        const { data: booking, error: bookingError } = await supabase
            .from('bookings')
            .select('*')
            .eq('id', booking_id)
            .eq('user_id', req.user!.id)
            .single();

        if (bookingError || !booking) {
            return res.status(404).json({ error: 'Booking not found' });
        }

        const payableError = bookingPayableError(booking);
        if (payableError) {
            return res.status(400).json({ error: payableError });
        }

        const amount = Number(booking.total_amount);
        const paymentReference = generatePaymentReference();

        const paystackResponse = await initializePayment({
            email: req.user!.email,
            amount: ngnToKobo(amount),
            reference: paymentReference,
            metadata: {
                booking_id,
                user_id: req.user!.id,
                booking_reference: booking.booking_reference
            }
        });

        const { data: payment, error: paymentError } = await supabase
            .from('payments')
            .insert([{
                booking_id,
                user_id: req.user!.id,
                amount,
                currency: 'NGN',
                payment_reference: paymentReference,
                paystack_reference: paystackResponse.data.reference,
                status: 'PENDING'
            }])
            .select()
            .single();

        if (paymentError) {
            console.error('Payment record creation error:', paymentError);
            return res.status(500).json({ error: 'Failed to create payment record' });
        }

        res.status(200).json({
            message: 'Payment initialized successfully',
            payment_url: paystackResponse.data.authorization_url,
            reference: paymentReference,
            payment
        });
    } catch (error: any) {
        console.error('Payment initialization error:', error);
        res.status(500).json({ error: 'Payment initialization failed' });
    }
});

/**
 * GET /api/payments/verify/:reference
 * Verify the caller's own payment with Paystack and settle it.
 */
router.get('/verify/:reference', requireAuth, async (req: Request, res: Response) => {
    try {
        const reference = String(req.params.reference);

        // The payment must exist and belong to the caller.
        const { data: payment, error: lookupError } = await supabase
            .from('payments')
            .select('*')
            .eq('payment_reference', reference)
            .eq('user_id', req.user!.id)
            .single();

        if (lookupError || !payment) {
            return res.status(404).json({ error: 'Payment not found' });
        }

        const paystackResponse = await verifyPayment(reference);
        if (!paystackResponse.status || !paystackResponse.data) {
            return res.status(400).json({ error: 'Payment verification failed' });
        }

        const paymentData = paystackResponse.data;

        if (paymentData.status !== 'success') {
            if (payment.status === 'PENDING') {
                await supabase
                    .from('payments')
                    .update({ status: 'FAILED', metadata: paymentData })
                    .eq('id', payment.id);
            }
            return res.status(200).json({
                message: 'Payment not successful',
                status: paymentData.status
            });
        }

        const result = await settleSuccessfulPayment(payment, paymentData, req.user!.email);
        if (!result.ok) {
            return res.status(400).json({ error: result.error });
        }

        res.status(200).json({
            message: 'Payment verified successfully',
            status: paymentData.status,
            reference
        });
    } catch (error: any) {
        console.error('Payment verification error:', error);
        res.status(500).json({ error: 'Payment verification failed' });
    }
});

/**
 * POST /api/payments/webhook
 * Handle Paystack webhook events. Signature is HMAC-SHA512 over the RAW
 * request body (captured in index.ts), compared in constant time.
 */
router.post('/webhook', async (req: Request, res: Response) => {
    try {
        const secret = process.env.PAYSTACK_SECRET_KEY;
        if (!secret) {
            console.error('[Payments] PAYSTACK_SECRET_KEY not configured');
            return res.status(500).json({ error: 'Webhook not configured' });
        }

        const rawBody = req.rawBody;
        const signature = req.headers['x-paystack-signature'];
        if (!rawBody || typeof signature !== 'string') {
            return res.status(400).json({ error: 'Invalid signature' });
        }

        const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
        const expectedBuf = Buffer.from(expected);
        const signatureBuf = Buffer.from(signature);
        if (expectedBuf.length !== signatureBuf.length || !crypto.timingSafeEqual(expectedBuf, signatureBuf)) {
            return res.status(400).json({ error: 'Invalid signature' });
        }

        const event = req.body;

        if (event.event === 'charge.success' && event.data?.reference) {
            const { data: payment } = await supabase
                .from('payments')
                .select('*')
                .eq('paystack_reference', event.data.reference)
                .single();

            if (payment) {
                await settleSuccessfulPayment(payment, event.data);
            } else {
                console.warn(`[Payments] Webhook for unknown reference ${event.data.reference}`);
            }
        }

        res.status(200).json({ message: 'Webhook received' });
    } catch (error: any) {
        console.error('Webhook error:', error);
        res.status(500).json({ error: 'Webhook processing failed' });
    }
});

/**
 * GET /api/payments/user
 * Get all payments for the logged-in user
 */
router.get('/user', requireAuth, async (req: Request, res: Response) => {
    try {
        const { data: payments, error } = await supabase
            .from('payments')
            .select('*, bookings(*)')
            .eq('user_id', req.user!.id)
            .order('created_at', { ascending: false })
            .range(parsePagination(req).offset, parsePagination(req).rangeEnd);

        if (error) {
            console.error('Fetch payments error:', error);
            return res.status(500).json({ error: 'Failed to fetch payments' });
        }

        res.status(200).json({ payments });
    } catch (error: any) {
        console.error('Get payments error:', error);
        res.status(500).json({ error: 'Failed to fetch payments' });
    }
});

export default router;
