// Shared rules for when a booking may be paid.
//
// Package bookings are priced from the packages table, so they can be paid
// while PENDING. Custom bookings (flights/hotels/consultations) carry a
// client-supplied price for inventory we do not control, so an admin must
// review and CONFIRM them (adjusting the price if needed) before payment.
export const bookingPayableError = (booking: any): string | null => {
    if (!booking) return 'Booking not found';
    if (booking.status === 'PAID') return 'Booking already paid';
    if (booking.status === 'CANCELLED') return 'Booking is cancelled';
    if (booking.status === 'COMPLETED') return 'Booking is already completed';
    if (!['PENDING', 'CONFIRMED'].includes(booking.status)) return 'Booking is not payable';
    if (!(Number(booking.total_amount) > 0)) return 'Booking has no payable amount';
    if (booking.currency && booking.currency !== 'NGN') return 'Unsupported booking currency';
    const isCustom = !booking.package_id && booking.booking_type && booking.booking_type !== 'package';
    if (isCustom && booking.status !== 'CONFIRMED') {
        return 'This booking must be confirmed by our team before payment';
    }
    return null;
};
