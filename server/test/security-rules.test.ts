import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookingPayableError } from '../src/services/bookingRules.js';
import { isEmail, cleanString, cleanNumber, cleanStringArray } from '../src/utils/validate.js';

test('package booking can be paid while PENDING', () => {
    assert.equal(bookingPayableError({
        status: 'PENDING', total_amount: 2500000, currency: 'NGN',
        package_id: 'pkg-1', booking_type: 'package'
    }), null);
});

test('custom flight/hotel booking cannot be paid before admin confirmation', () => {
    const booking = {
        status: 'PENDING', total_amount: 100, currency: 'NGN',
        package_id: null, booking_type: 'flight'
    };
    assert.match(bookingPayableError(booking) ?? '', /confirmed by our team/);
    assert.equal(bookingPayableError({ ...booking, status: 'CONFIRMED' }), null);
});

test('paid/cancelled/zero bookings are not payable', () => {
    const base = { total_amount: 100, currency: 'NGN', package_id: 'p', booking_type: 'package' };
    assert.match(bookingPayableError({ ...base, status: 'PAID' }) ?? '', /already paid/);
    assert.match(bookingPayableError({ ...base, status: 'CANCELLED' }) ?? '', /cancelled/);
    assert.match(bookingPayableError({ ...base, status: 'PENDING', total_amount: 0 }) ?? '', /no payable amount/);
    assert.match(bookingPayableError({ ...base, status: 'PENDING', total_amount: -5 }) ?? '', /no payable amount/);
});

test('validators reject bad input', () => {
    assert.equal(isEmail('a@b.com'), true);
    assert.equal(isEmail('not-an-email'), false);
    assert.equal(isEmail(42), false);
    assert.equal(cleanString('  hi  ', 10), 'hi');
    assert.equal(cleanString('x'.repeat(11), 10), null);
    assert.equal(cleanString('', 10), null);
    assert.equal(cleanString('', 10, false), '');
    assert.equal(cleanNumber('5', 0, 10), 5);
    assert.equal(cleanNumber(-1, 0, 10), null);
    assert.equal(cleanNumber('abc', 0, 10), null);
    assert.deepEqual(cleanStringArray([' a ', 'b']), ['a', 'b']);
    assert.equal(cleanStringArray('nope'), null);
    assert.equal(cleanStringArray([42]), null);
});
