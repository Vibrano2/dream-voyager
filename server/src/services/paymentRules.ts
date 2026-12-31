// Pure duplicate-payment and settlement policy, unit-tested without a
// database. Routes/services enforce these decisions inside transactions
// with row locks; this module only decides.

export type InitializeDecision =
    | { action: 'create' }
    | { action: 'reuse-pending'; payment: any }
    | { action: 'block'; status: number; error: string };

// Existing payments for a booking, newest first or any order. A SUCCESS
// payment means the booking is paid even if its status lagged behind.
// A PENDING payment is reused (same reference/checkout link) when its
// amount still matches the booking total and we stored the checkout URL;
// otherwise initialization is blocked rather than minting a second
// payable link for the same booking.
export const decideInitialize = (
    booking: any,
    existingPayments: readonly any[]
): InitializeDecision => {
    if (existingPayments.some((p) => p.status === 'SUCCESS')) {
        return { action: 'block', status: 409, error: 'Booking already paid' };
    }
    const pending = existingPayments.find((p) => p.status === 'PENDING');
    if (pending) {
        const metadata = typeof pending.metadata === 'string'
            ? safeParse(pending.metadata)
            : pending.metadata;
        const sameAmount = Number(pending.amount) === Number(booking?.total_amount);
        if (sameAmount && metadata?.authorization_url) {
            return { action: 'reuse-pending', payment: { ...pending, metadata } };
        }
        return {
            action: 'block',
            status: 409,
            error: 'A payment is already pending for this booking. Complete it or contact support before starting another.',
        };
    }
    return { action: 'create' };
};

const safeParse = (value: string): any => {
    try { return JSON.parse(value); } catch { return null; }
};

export type SettlementDecision =
    | { action: 'already-settled' }
    | { action: 'settle' }
    | { action: 'needs-refund'; reason: string };

// A successful charge must only flip a booking that is still payable.
// If the booking was already paid (including via another payment),
// cancelled, or completed, the money was taken for a booking that cannot
// absorb it: record needs-refund, never flip the booking.
export const decideSettlement = (args: {
    bookingStatus: string;
    paymentStatus: string;
    hasOtherSuccessPayment?: boolean;
}): SettlementDecision => {
    if (args.paymentStatus === 'SUCCESS') return { action: 'already-settled' };
    if (args.hasOtherSuccessPayment) {
        return { action: 'needs-refund', reason: 'booking_already_paid' };
    }
    if (args.bookingStatus === 'PAID') {
        return { action: 'needs-refund', reason: 'booking_already_paid' };
    }
    if (args.bookingStatus === 'CANCELLED') {
        return { action: 'needs-refund', reason: 'booking_cancelled' };
    }
    if (args.bookingStatus === 'COMPLETED') {
        return { action: 'needs-refund', reason: 'booking_completed' };
    }
    if (!['PENDING', 'CONFIRMED'].includes(args.bookingStatus)) {
        return { action: 'needs-refund', reason: 'booking_not_payable' };
    }
    return { action: 'settle' };
};
