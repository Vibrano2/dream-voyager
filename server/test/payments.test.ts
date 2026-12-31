import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import {
    verifyPaystackSignature, reducedSettlementMetadata,
    generatePaymentReference, paystackConfigured,
    initializePayment, verifyPayment, PaystackNotConfiguredError,
} from '../src/services/paystack.js';
import { bookingPayableError } from '../src/services/bookingRules.js';
import { decideInitialize, decideSettlement } from '../src/services/paymentRules.js';
import { jwtSecret } from '../src/services/tokens.js';
import { DUMMY_PASSWORD_HASH } from '../src/services/authService.js';
import { parseSiteSettings, DEFAULT_SITE_SETTINGS } from '../src/services/siteSettings.js';
import { deliveryDownloadError } from '../src/routes/deliveries.js';

test('webhook HMAC: valid signature passes, tampered/wrong/missing fails', () => {
    const secret = 'test-webhook-secret';
    const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'r1' } }));
    const signature = crypto.createHmac('sha512', secret).update(body).digest('hex');
    assert.equal(verifyPaystackSignature(body, signature, secret), true);
    assert.equal(verifyPaystackSignature(body, signature, 'other-secret'), false);
    assert.equal(verifyPaystackSignature(Buffer.from('{"event":"charge.success"}'), signature, secret), false);
    assert.equal(verifyPaystackSignature(body, 'abcd', secret), false);
    assert.equal(verifyPaystackSignature(body, undefined, secret), false);
    assert.equal(verifyPaystackSignature(undefined, signature, secret), false);
    assert.equal(verifyPaystackSignature(body, signature, undefined), false);
});

test('package booking without package_id is not payable at a client price', () => {
    const booking = {
        status: 'PENDING', total_amount: 1, currency: 'NGN',
        package_id: null, booking_type: 'package',
    };
    assert.match(bookingPayableError(booking) ?? '', /confirmed by our team/);
    // Even CONFIRMED: a package booking needs a real package (admin
    // confirmation reclassifies legacy rows to custom first).
    assert.match(bookingPayableError({ ...booking, status: 'CONFIRMED' }) ?? '', /confirmed/);
    assert.match(bookingPayableError({ ...booking, booking_type: undefined }) ?? '', /confirmed/);
    // Reclassified custom booking pays only after confirmation.
    const custom = { ...booking, booking_type: 'custom', total_amount: 500000 };
    assert.match(bookingPayableError(custom) ?? '', /confirmed/);
    assert.equal(bookingPayableError({ ...custom, status: 'CONFIRMED' }), null);
    // Real package booking still pays while PENDING.
    assert.equal(bookingPayableError({ ...booking, package_id: 'pkg-1', total_amount: 500000 }), null);
});

test('duplicate initialize: SUCCESS blocks, PENDING reuses or blocks', () => {
    const booking = { id: 'b1', total_amount: 1000, status: 'PENDING' };
    assert.equal(decideInitialize(booking, []).action, 'create');
    assert.equal(decideInitialize(booking, [{ status: 'FAILED' }]).action, 'create');

    const paid = decideInitialize(booking, [{ status: 'SUCCESS' }]);
    assert.equal(paid.action, 'block');
    if (paid.action === 'block') assert.equal(paid.status, 409);

    const pending = {
        status: 'PENDING', amount: 1000, payment_reference: 'DV-PAY-1',
        metadata: { authorization_url: 'https://checkout.example/x', access_code: 'ac' },
    };
    const reuse = decideInitialize(booking, [pending]);
    assert.equal(reuse.action, 'reuse-pending');
    if (reuse.action === 'reuse-pending') {
        assert.equal(reuse.payment.payment_reference, 'DV-PAY-1');
    }
    // Stored as a JSON string (MySQL JSON may arrive either way).
    assert.equal(
        decideInitialize(booking, [{ ...pending, metadata: JSON.stringify(pending.metadata) }]).action,
        'reuse-pending'
    );
    // Amount changed since the pending payment: block, never reuse.
    assert.equal(decideInitialize({ ...booking, total_amount: 2000 }, [pending]).action, 'block');
    // Pending with no checkout URL yet (in flight): block.
    assert.equal(decideInitialize(booking, [{ ...pending, metadata: null }]).action, 'block');
});

test('settlement guard: paid/cancelled/completed/other-success needs refund', () => {
    assert.equal(
        decideSettlement({ bookingStatus: 'PENDING', paymentStatus: 'PENDING' }).action, 'settle');
    assert.equal(
        decideSettlement({ bookingStatus: 'CONFIRMED', paymentStatus: 'PENDING' }).action, 'settle');
    assert.equal(
        decideSettlement({ bookingStatus: 'PAID', paymentStatus: 'SUCCESS' }).action,
        'already-settled');
    for (const bookingStatus of ['PAID', 'CANCELLED', 'COMPLETED']) {
        const decision = decideSettlement({ bookingStatus, paymentStatus: 'PENDING' });
        assert.equal(decision.action, 'needs-refund', bookingStatus);
    }
    const dup = decideSettlement({
        bookingStatus: 'PENDING', paymentStatus: 'PENDING', hasOtherSuccessPayment: true,
    });
    assert.equal(dup.action, 'needs-refund');
    if (dup.action === 'needs-refund') assert.equal(dup.reason, 'booking_already_paid');
});

test('settlement metadata is reduced to reconciliation fields', () => {
    const reduced = reducedSettlementMetadata({
        reference: 'r1', amount: 100000, currency: 'NGN', status: 'success',
        channel: 'card', customer: { email: 'a@b.com' }, authorization: { last4: '1234' },
    }, { needs_refund: true });
    assert.deepEqual(reduced, {
        reference: 'r1', amount: 100000, currency: 'NGN', status: 'success',
        channel: 'card', needs_refund: true,
    });
});

test('payment reference is crypto-random and unique', () => {
    const a = generatePaymentReference();
    const b = generatePaymentReference();
    assert.notEqual(a, b);
    assert.match(a, /^DV-PAY-\d+-[0-9a-f]{32}$/);
});

test('paystack fails closed with 503 error when key is missing', async () => {
    const saved = process.env.PAYSTACK_SECRET_KEY;
    delete process.env.PAYSTACK_SECRET_KEY;
    try {
        assert.equal(paystackConfigured(), false);
        await assert.rejects(
            () => initializePayment({ email: 'a@b.com', amount: 100 }),
            (e: any) => e instanceof PaystackNotConfiguredError && e.status === 503
        );
        await assert.rejects(
            () => verifyPayment('DV-PAY-1'),
            (e: any) => e instanceof PaystackNotConfiguredError && e.status === 503
        );
    } finally {
        if (saved !== undefined) process.env.PAYSTACK_SECRET_KEY = saved;
    }
});

test('jwtSecret: required min 32 chars outside tests, no fallback', () => {
    const savedEnv = process.env.NODE_ENV;
    const savedSecret = process.env.JWT_SECRET;
    try {
        process.env.NODE_ENV = 'production';
        delete process.env.JWT_SECRET;
        assert.throws(() => jwtSecret(), /at least 32/);
        process.env.JWT_SECRET = 'short';
        assert.throws(() => jwtSecret(), /at least 32/);
        process.env.JWT_SECRET = 'x'.repeat(32);
        assert.equal(jwtSecret(), 'x'.repeat(32));
        process.env.NODE_ENV = 'development';
        delete process.env.JWT_SECRET;
        assert.throws(() => jwtSecret(), /at least 32/);
    } finally {
        process.env.NODE_ENV = savedEnv;
        if (savedSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = savedSecret;
    }
});

test('login dummy hash is a valid bcrypt hash that never matches', async () => {
    assert.match(DUMMY_PASSWORD_HASH, /^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/);
    assert.equal(DUMMY_PASSWORD_HASH.length, 60);
    assert.equal(await bcrypt.compare('any-password', DUMMY_PASSWORD_HASH), false);
});

test('site settings parsing: row authoritative, missing row defaults', () => {
    assert.deepEqual(parseSiteSettings(null), DEFAULT_SITE_SETTINGS);
    assert.deepEqual(
        parseSiteSettings({ allow_registration: 0, require_email_verification: 1, maintenance_mode: 0 }),
        { allow_registration: false, require_email_verification: true, maintenance_mode: false }
    );
    assert.deepEqual(
        parseSiteSettings({ allow_registration: 1, require_email_verification: 0, maintenance_mode: 1 }),
        { allow_registration: true, require_email_verification: false, maintenance_mode: true }
    );
});

test('delivery download requires available status and unexpired', () => {
    const now = Date.now();
    assert.equal(deliveryDownloadError({ status: 'available', expires_at: null }, now), null);
    assert.equal(
        deliveryDownloadError({ status: 'available', expires_at: new Date(now + 1000) }, now), null);
    assert.match(deliveryDownloadError({ status: 'expired', expires_at: null }, now) ?? '', /no longer/);
    assert.match(
        deliveryDownloadError({ status: 'available', expires_at: new Date(now - 1000) }, now) ?? '',
        /expired/);
});
