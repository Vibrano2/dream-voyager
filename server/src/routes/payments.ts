import express, { Request, Response } from 'express';
import crypto from 'crypto';
import { requireAuth } from '../middleware/auth.js';
import { initializePayment, verifyPayment, generatePaymentReference, ngnToKobo } from '../services/paystack.js';
import { query, queryOne, execute, withTransaction, normalizeRow } from '../config/db.js';
import { sendBookingConfirmation } from '../services/emailService.js';
import { bookingPayableError } from '../services/bookingRules.js';
import { parsePagination } from '../utils/validate.js';

const router = express.Router();

/**
 * Settle a payment that Paystack reports as successful.
 * The amount/currency actually paid must match the booking total exactly;
 * anything else is recorded as FAILED and the booking is left untouched.
 * Idempotent: an already-SUCCESS payment is returned without re-emailing.
 * Payment + booking updates run in one transaction with row locks, so a
 * webhook and a verify racing each other cannot double-settle.
 */
const settleSuccessfulPayment = async (payment: any, paystackData: any, notifyEmail?: string) => {
    if (payment.status === 'SUCCESS') {
        return { ok: true, alreadySettled: true };
    }

    const outcome = await withTransaction(async (conn) => {
        const lockedPayment = await queryOne(
            'SELECT * FROM payments WHERE id = ? FOR UPDATE', [payment.id], conn
        );
        if (!lockedPayment) return { ok: false, error: 'Payment not found' };
        if (lockedPayment.status === 'SUCCESS') return { ok: true, alreadySettled: true };

        const booking = await queryOne(
            `SELECT b.*, p.title AS package_title, u.email AS user_email
             FROM bookings b
             LEFT JOIN packages p ON p.id = b.package_id
             LEFT JOIN profiles u ON u.id = b.user_id
             WHERE b.id = ? FOR UPDATE`,
            [lockedPayment.booking_id], conn
        );
        if (!booking) return { ok: false, error: 'Booking not found for payment' };

        const expectedKobo = ngnToKobo(Number(booking.total_amount));
        const paidKobo = Number(paystackData.amount);
        const currencyOk = !paystackData.currency || paystackData.currency === 'NGN';

        if (paystackData.status !== 'success' || paidKobo !== expectedKobo || !currencyOk) {
            await execute(
                "UPDATE payments SET status = 'FAILED', metadata = ? WHERE id = ?",
                [JSON.stringify(paystackData), lockedPayment.id], conn
            );
            console.error(
                `[Payments] Amount/status mismatch for ${lockedPayment.payment_reference}: ` +
                `paid ${paidKobo} kobo (${paystackData.currency}, ${paystackData.status}), expected ${expectedKobo} kobo`
            );
            return { ok: false, error: 'Payment amount does not match booking total' };
        }

        await execute(
            "UPDATE payments SET status = 'SUCCESS', metadata = ? WHERE id = ?",
            [JSON.stringify(paystackData), lockedPayment.id], conn
        );

        let emailBooking: any = null;
        if (booking.status !== 'PAID') {
            await execute("UPDATE bookings SET status = 'PAID' WHERE id = ?", [booking.id], conn);
            emailBooking = booking;
        }
        return { ok: true, alreadySettled: false, emailBooking };
    });

    if (outcome.ok && outcome.emailBooking) {
        const booking = outcome.emailBooking;
        const email = notifyEmail || booking.user_email;
        if (email) {
            await sendBookingConfirmation(email, {
                id: booking.id,
                booking_reference: booking.booking_reference,
                package_title: booking.package_title ?? undefined,
                travel_date: booking.travel_date
                    ? new Date(booking.travel_date).toDateString() : undefined,
                passengers: booking.passengers,
                total_amount: Number(booking.total_amount),
                paid: true
            });
        }
    }
    return outcome;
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

        const booking = await queryOne(
            'SELECT * FROM bookings WHERE id = ? AND user_id = ? LIMIT 1',
            [booking_id, req.user!.id]
        );
        if (!booking) {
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

        const paymentId = crypto.randomUUID();
        try {
            await execute(
                `INSERT INTO payments
                    (id, booking_id, user_id, amount, currency, payment_method,
                     payment_reference, paystack_reference, status)
                 VALUES (?, ?, ?, ?, 'NGN', 'paystack', ?, ?, 'PENDING')`,
                [paymentId, booking_id, req.user!.id, amount,
                 paymentReference, paystackResponse.data.reference]
            );
        } catch (paymentError) {
            console.error('Payment record creation error:', paymentError);
            return res.status(500).json({ error: 'Failed to create payment record' });
        }
        const payment = await queryOne('SELECT * FROM payments WHERE id = ?', [paymentId]);

        res.status(200).json({
            message: 'Payment initialized successfully',
            payment_url: paystackResponse.data.authorization_url,
            reference: paymentReference,
            payment: normalizeRow(payment)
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
        const payment = await queryOne(
            'SELECT * FROM payments WHERE payment_reference = ? AND user_id = ? LIMIT 1',
            [reference, req.user!.id]
        );
        if (!payment) {
            return res.status(404).json({ error: 'Payment not found' });
        }

        const paystackResponse = await verifyPayment(reference);
        if (!paystackResponse.status || !paystackResponse.data) {
            return res.status(400).json({ error: 'Payment verification failed' });
        }

        const paymentData = paystackResponse.data;

        if (paymentData.status !== 'success') {
            if (payment.status === 'PENDING') {
                await execute(
                    "UPDATE payments SET status = 'FAILED', metadata = ? WHERE id = ?",
                    [JSON.stringify(paymentData), payment.id]
                );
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
            const payment = await queryOne(
                'SELECT * FROM payments WHERE paystack_reference = ? LIMIT 1',
                [event.data.reference]
            );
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
 * Get all payments for the logged-in user (with nested booking)
 */
router.get('/user', requireAuth, async (req: Request, res: Response) => {
    try {
        const { limit, offset } = parsePagination(req);
        const payments = await query(
            `SELECT pay.*, b.id AS bk_id, b.booking_reference AS bk_reference,
                    b.status AS bk_status, b.total_amount AS bk_total,
                    b.travel_date AS bk_travel_date, b.passengers AS bk_passengers,
                    b.package_id AS bk_package_id, b.booking_type AS bk_type,
                    b.created_at AS bk_created_at
             FROM payments pay
             LEFT JOIN bookings b ON b.id = pay.booking_id
             WHERE pay.user_id = ?
             ORDER BY pay.created_at DESC LIMIT ${limit} OFFSET ${offset}`,
            [req.user!.id]
        );
        const shaped = payments.map((row: any) => {
            const { bk_id, bk_reference, bk_status, bk_total, bk_travel_date,
                    bk_passengers, bk_package_id, bk_type, bk_created_at, ...payment } = row;
            return {
                ...normalizeRow(payment),
                bookings: bk_id ? {
                    id: bk_id,
                    booking_reference: bk_reference,
                    status: bk_status,
                    total_amount: bk_total,
                    travel_date: bk_travel_date,
                    passengers: bk_passengers,
                    package_id: bk_package_id,
                    booking_type: bk_type,
                    created_at: bk_created_at instanceof Date
                        ? bk_created_at.toISOString() : bk_created_at,
                } : null,
            };
        });
        res.status(200).json({ payments: shaped });
    } catch (error: any) {
        console.error('Get payments error:', error);
        res.status(500).json({ error: 'Failed to fetch payments' });
    }
});

export default router;
