import axios from 'axios';
import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const PAYSTACK_BASE_URL = 'https://api.paystack.co';
const PAYSTACK_TIMEOUT_MS = 15_000;

// Read lazily so a missing key fails closed per request (503) instead of
// sending "Bearer undefined" to Paystack, and so key rotation needs no
// code change.
export const paystackConfigured = (): boolean =>
    Boolean(process.env.PAYSTACK_SECRET_KEY);

export class PaystackNotConfiguredError extends Error {
    status = 503;
    constructor() {
        super('Payments are not configured');
    }
}

const secretKey = (): string => {
    const key = process.env.PAYSTACK_SECRET_KEY;
    if (!key) throw new PaystackNotConfiguredError();
    return key;
};

interface InitializePaymentParams {
    email: string;
    amount: number; // in kobo (NGN smallest unit)
    reference?: string;
    callback_url?: string;
    metadata?: Record<string, any>;
}

interface PaystackResponse {
    status: boolean;
    message: string;
    data: any;
}

/**
 * Initialize a Paystack payment transaction (NGN only).
 */
export const initializePayment = async (params: InitializePaymentParams): Promise<PaystackResponse> => {
    const key = secretKey();
    try {
        const response = await axios.post(
            `${PAYSTACK_BASE_URL}/transaction/initialize`,
            {
                email: params.email,
                amount: params.amount,
                currency: 'NGN',
                reference: params.reference,
                callback_url: params.callback_url || `${process.env.CLIENT_URL}/payment/callback`,
                metadata: params.metadata || {}
            },
            {
                timeout: PAYSTACK_TIMEOUT_MS,
                headers: {
                    Authorization: `Bearer ${key}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        return response.data;
    } catch (error: any) {
        console.error('Paystack initialization error:', error.response?.data || error.message);
        throw new Error(error.response?.data?.message || 'Payment initialization failed');
    }
};

/**
 * Verify a Paystack payment transaction
 */
export const verifyPayment = async (reference: string): Promise<PaystackResponse> => {
    const key = secretKey();
    try {
        const response = await axios.get(
            `${PAYSTACK_BASE_URL}/transaction/verify/${encodeURIComponent(reference)}`,
            {
                timeout: PAYSTACK_TIMEOUT_MS,
                headers: {
                    Authorization: `Bearer ${key}`
                }
            }
        );

        return response.data;
    } catch (error: any) {
        console.error('Paystack verification error:', error.response?.data || error.message);
        throw new Error(error.response?.data?.message || 'Payment verification failed');
    }
};

// Verify a webhook signature: HMAC-SHA512 over the RAW request body,
// compared in constant time. Pure helper so it is unit-testable.
export const verifyPaystackSignature = (
    rawBody: Buffer | string | undefined | null,
    signature: unknown,
    secret: string | undefined | null
): boolean => {
    if (!rawBody || typeof signature !== 'string' || !signature || !secret) return false;
    const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
    const expectedBuf = Buffer.from(expected);
    const signatureBuf = Buffer.from(signature);
    return expectedBuf.length === signatureBuf.length &&
        crypto.timingSafeEqual(expectedBuf, signatureBuf);
};

// What we persist from a Paystack transaction payload. The full payload
// carries customer/card-adjacent fields we do not need at rest; keep only
// the reconciliation fields, plus any server-side flags (needs_refund).
export const reducedSettlementMetadata = (
    data: any,
    extra: Record<string, any> = {}
): Record<string, any> => ({
    reference: data?.reference ?? null,
    amount: data?.amount ?? null,
    currency: data?.currency ?? null,
    status: data?.status ?? null,
    channel: data?.channel ?? null,
    ...extra,
});

/**
 * Generate a unique, unguessable payment reference.
 */
export const generatePaymentReference = (): string =>
    `DV-PAY-${Date.now()}-${crypto.randomBytes(16).toString('hex')}`;

/**
 * Convert NGN to kobo (Paystack uses kobo)
 */
export const ngnToKobo = (amount: number): number => {
    return Math.round(amount * 100);
};

/**
 * Convert kobo to NGN
 */
export const koboToNgn = (amount: number): number => {
    return amount / 100;
};
