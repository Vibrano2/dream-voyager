import crypto from 'crypto';
import { query, queryOne, execute, withTransaction } from '../config/db.js';
import {
    initializePayment, generatePaymentReference, ngnToKobo,
    paystackConfigured, PaystackNotConfiguredError,
} from './paystack.js';
import { bookingPayableError } from './bookingRules.js';
import { decideInitialize } from './paymentRules.js';

// Shared payment initialization for both endpoints
// (POST /api/payments/initialize and POST /api/bookings/:id/payment).
//
// Duplicate guard: inside a transaction the booking row is locked, its
// payable state and existing payments are rechecked, and a PENDING
// payment row is inserted before Paystack is called. A concurrent or
// repeat initialize therefore sees that PENDING row and reuses/blocks
// instead of minting a second payable checkout link. If Paystack
// initialization fails, the placeholder is marked FAILED so the user
// can retry.

export interface InitializeResult {
    ok: boolean;
    status: number;
    error?: string;
    reference?: string;
    authorization_url?: string;
    access_code?: string;
    payment?: any;
    reused?: boolean;
}

export const initializeBookingPayment = async (args: {
    bookingId: string;
    userId: string;
    email: string;
    callbackUrl?: string;
}): Promise<InitializeResult> => {
    if (!paystackConfigured()) {
        return { ok: false, status: 503, error: 'Payments are not configured' };
    }

    const prepared = await withTransaction(async (conn) => {
        // Owner-scoped in SQL: a non-owner gets the same 404 as a
        // missing booking (admins cannot pay for another user either).
        const booking = await queryOne(
            'SELECT * FROM bookings WHERE id = ? AND user_id = ? FOR UPDATE',
            [args.bookingId, args.userId], conn
        );
        if (!booking) return { ok: false, status: 404, error: 'Booking not found' } as InitializeResult;
        const payableError = bookingPayableError(booking);
        if (payableError) return { ok: false, status: 400, error: payableError } as InitializeResult;

        const existing = await query(
            `SELECT * FROM payments WHERE booking_id = ? AND status IN ('SUCCESS', 'PENDING')
             ORDER BY created_at DESC FOR UPDATE`,
            [booking.id], conn
        );
        const decision = decideInitialize(booking, existing);
        if (decision.action === 'block') {
            return { ok: false, status: decision.status, error: decision.error } as InitializeResult;
        }
        if (decision.action === 'reuse-pending') {
            return {
                ok: true,
                status: 200,
                reused: true,
                reference: decision.payment.payment_reference,
                authorization_url: decision.payment.metadata.authorization_url,
                access_code: decision.payment.metadata.access_code,
                payment: decision.payment,
            } as InitializeResult;
        }

        const paymentId = crypto.randomUUID();
        const reference = generatePaymentReference();
        await execute(
            `INSERT INTO payments
                (id, booking_id, user_id, amount, currency, payment_method,
                 payment_reference, paystack_reference, status)
             VALUES (?, ?, ?, ?, 'NGN', 'paystack', ?, ?, 'PENDING')`,
            [paymentId, booking.id, args.userId, Number(booking.total_amount), reference, reference],
            conn
        );
        return {
            ok: true, status: 200, booking, paymentId, reference,
        } as InitializeResult & { booking: any; paymentId: string };
    });

    if (!prepared.ok || prepared.reused) return prepared;
    const { booking, paymentId, reference } = prepared as any;

    let paystackData: any;
    try {
        const response = await initializePayment({
            email: args.email,
            amount: ngnToKobo(Number(booking.total_amount)),
            reference,
            callback_url: args.callbackUrl,
            metadata: {
                booking_id: booking.id,
                booking_reference: booking.booking_reference,
                user_id: args.userId,
            },
        });
        if (!response.status || !response.data?.authorization_url) {
            throw new Error('Payment initialization failed');
        }
        paystackData = response.data;
    } catch (error: any) {
        // Free the booking for a retry: this attempt never became payable.
        await execute(
            "UPDATE payments SET status = 'FAILED' WHERE id = ? AND status = 'PENDING'",
            [paymentId]
        ).catch(() => {});
        if (error instanceof PaystackNotConfiguredError) {
            return { ok: false, status: 503, error: 'Payments are not configured' };
        }
        console.error('Payment initialization error:', error);
        return { ok: false, status: 500, error: 'Payment initialization failed' };
    }

    await execute(
        `UPDATE payments SET paystack_reference = ?, metadata = ?
         WHERE id = ? AND status = 'PENDING'`,
        [
            paystackData.reference || reference,
            JSON.stringify({
                authorization_url: paystackData.authorization_url,
                access_code: paystackData.access_code,
            }),
            paymentId,
        ]
    );
    const payment = await queryOne('SELECT * FROM payments WHERE id = ?', [paymentId]);
    return {
        ok: true,
        status: 200,
        reference,
        authorization_url: paystackData.authorization_url,
        access_code: paystackData.access_code,
        payment,
    };
};
