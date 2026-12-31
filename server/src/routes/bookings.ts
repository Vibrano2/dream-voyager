import express, { Request, Response } from 'express';
import crypto from 'crypto';
import { queryOne, execute, buildUpdate, normalizeRow } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { hasScope } from '../services/adminScopes.js';
import { sendBookingConfirmation } from '../services/emailService.js';
import { initializeBookingPayment } from '../services/paymentInit.js';
import { isCustomPricedBooking } from '../services/bookingRules.js';
import { listBookings, getBookingById } from '../services/bookingQueries.js';
import { isEmail, cleanString, parsePagination } from '../utils/validate.js';
import { canAccessOwned, isOwner, listScopeUserId } from '../services/ownership.js';
import { parseAttribution, parsePhoneConsent, ATTRIBUTION_FIELDS } from '../services/attribution.js';

const router = express.Router();

const generateBookingReference = (): string => {
    const random = Math.floor(Math.random() * 999999);
    return `DV-${String(random).padStart(6, '0')}`;
};

// GET /api/bookings - Get all bookings for the logged in user (or all if admin)
router.get('/', requireAuth, async (req: Request, res: Response) => {
    try {
        const { limit, offset } = parsePagination(req);
        const data = await listBookings(
            listScopeUserId({ id: req.user.id, scopes: req.scopes }, 'bookings'), limit, offset
        );
        res.json(data);
    } catch (error: any) {
        console.error('List bookings error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/bookings/:id - Get specific booking details
router.get('/:id', requireAuth, async (req: Request, res: Response) => {
    try {
        const data = await getBookingById(String(req.params.id));
        if (!data) {
            return res.status(404).json({ error: 'Booking not found' });
        }
        if (!canAccessOwned({ id: req.user.id, scopes: req.scopes }, data.user_id, 'bookings')) {
            return res.status(403).json({ error: 'Access denied' });
        }
        res.json(data);
    } catch (error: any) {
        console.error('Get booking error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/bookings - Create a new booking
router.post('/', requireAuth, async (req: Request, res: Response) => {
    const {
        package_id,
        passengers,
        travel_date,
        passenger_details,
        special_requests,
        contact_email,
        contact_phone,
        custom_price, // For flights or custom bookings
        booking_type = 'package' // 'package' or 'flight' or 'custom'
    } = req.body ?? {};

    try {
        const passengerCount = passengers === undefined ? 1 : Number(passengers);
        if (!Number.isInteger(passengerCount) || passengerCount < 1 || passengerCount > 20) {
            return res.status(400).json({ error: 'passengers must be an integer between 1 and 20' });
        }
        if (!['package', 'flight', 'hotel', 'consultation', 'custom'].includes(booking_type)) {
            return res.status(400).json({ error: 'Invalid booking_type' });
        }
        if (travel_date && Number.isNaN(Date.parse(travel_date))) {
            return res.status(400).json({ error: 'Invalid travel_date' });
        }
        if (package_id !== undefined && package_id !== null && !cleanString(package_id, 64)) {
            return res.status(400).json({ error: 'Invalid package_id' });
        }
        if (passenger_details !== undefined &&
            (!Array.isArray(passenger_details) || passenger_details.length > 20 ||
             passenger_details.some((p: any) => !p || typeof p !== 'object' || Array.isArray(p)))) {
            return res.status(400).json({ error: 'Invalid passenger_details' });
        }
        if (special_requests !== undefined && special_requests !== null &&
            cleanString(special_requests, 2000, false) === null) {
            return res.status(400).json({ error: 'special_requests too long' });
        }
        if (contact_email !== undefined && contact_email !== null && contact_email !== '' && !isEmail(contact_email)) {
            return res.status(400).json({ error: 'Invalid contact_email' });
        }
        if (contact_phone !== undefined && contact_phone !== null &&
            cleanString(contact_phone, 30, false) === null) {
            return res.status(400).json({ error: 'Invalid contact_phone' });
        }

        // A 'package' request with no package_id is priced by the
        // client, never by the packages table: reclassify it as
        // 'custom' so it cannot be paid until an admin confirms the
        // price. A request with a package_id is package-priced.
        const effectiveBookingType = package_id
            ? 'package'
            : (booking_type === 'package' ? 'custom' : booking_type);

        let totalAmount = 0;

        if (package_id) {
            const packageData = await queryOne(
                'SELECT * FROM packages WHERE id = ? LIMIT 1', [package_id]
            );
            if (!packageData) {
                return res.status(404).json({ error: 'Package not found' });
            }
            if (!packageData.available) {
                return res.status(400).json({ error: 'Package is not available' });
            }
            totalAmount = Number(packageData.price) * passengerCount;
        } else if (custom_price !== undefined || booking_type === 'consultation') {
            // Custom prices are client-supplied estimates only. The booking
            // stays PENDING and cannot be paid until an admin confirms it
            // (see bookingRules.ts), at which point the price is reviewed.
            const basePrice = Number(custom_price) || 0;
            if (effectiveBookingType !== 'consultation' && !(basePrice > 0)) {
                return res.status(400).json({ error: 'custom_price must be a positive amount' });
            }
            if (basePrice < 0 || basePrice > 100_000_000) {
                return res.status(400).json({ error: 'custom_price out of range' });
            }
            totalAmount = basePrice * passengerCount;
        } else {
            return res.status(400).json({ error: 'Either package_id or custom_price is required' });
        }

        // Unique booking reference (retry on the unique-key race)
        const bookingId = crypto.randomUUID();
        let bookingReference = generateBookingReference();
        for (let attempt = 0; attempt < 10; attempt++) {
            try {
                const attribution = parseAttribution(req.body ?? {});
                const consent = parsePhoneConsent(req.body ?? {});
                const baseParams = [
                    bookingId, bookingReference, req.user.id, package_id || null,
                    passengerCount,
                    travel_date ? new Date(travel_date).toISOString().slice(0, 10) : null,
                    totalAmount,
                    JSON.stringify(passenger_details || []),
                    special_requests || null,
                    contact_email || null,
                    contact_phone || null,
                    effectiveBookingType,
                ];
                try {
                    await execute(
                        `INSERT INTO bookings
                            (id, booking_reference, user_id, package_id, passengers, travel_date,
                             total_amount, currency, status, passenger_details, special_requests,
                             contact_email, contact_phone, booking_type,
                             utm_source, utm_medium, utm_campaign, utm_term, utm_content,
                             landing_page, referrer, phone_marketing_consent, consent_recorded_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, 'NGN', 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [...baseParams,
                            ...ATTRIBUTION_FIELDS.map((f) => attribution[f]),
                            consent.phone_marketing_consent, consent.consent_recorded_at]
                    );
                } catch (insertError: any) {
                    // launch30 migration not applied yet: keep bookings
                    // working on the legacy column set (no attribution).
                    if (insertError?.code !== 'ER_BAD_FIELD_ERROR') throw insertError;
                    console.warn('[bookings] launch30 migration not applied yet, storing without attribution/consent');
                    await execute(
                        `INSERT INTO bookings
                            (id, booking_reference, user_id, package_id, passengers, travel_date,
                             total_amount, currency, status, passenger_details, special_requests,
                             contact_email, contact_phone, booking_type)
                         VALUES (?, ?, ?, ?, ?, ?, ?, 'NGN', 'PENDING', ?, ?, ?, ?, ?)`,
                        baseParams
                    );
                }
                break;
            } catch (error: any) {
                if (error?.code === 'ER_DUP_ENTRY' && attempt < 9) {
                    bookingReference = generateBookingReference();
                    continue;
                }
                throw error;
            }
        }

        const booking = await getBookingById(bookingId);

        // Only ever email the account address, a client-supplied
        // contact_email would let anyone spam arbitrary inboxes.
        if (req.user.email) {
            await sendBookingConfirmation(req.user.email, {
                id: booking.id,
                booking_reference: booking.booking_reference,
                package_title: booking.packages?.title ||
                    `${effectiveBookingType.charAt(0).toUpperCase() + effectiveBookingType.slice(1)} Booking`,
                travel_date: booking.travel_date,
                passengers: booking.passengers,
                total_amount: Number(booking.total_amount),
                paid: false,
            });
        }

        res.status(201).json({
            success: true,
            booking,
            message: 'Booking created successfully. Confirmation email sent.'
        });
    } catch (error: any) {
        console.error('Booking creation error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT /api/bookings/:id - Update booking (admin or owner)
router.put('/:id', requireAuth, async (req: Request, res: Response) => {
    try {
        const id = String(req.params.id);
        const body = req.body ?? {};

        const existingBooking = await queryOne('SELECT * FROM bookings WHERE id = ? LIMIT 1', [id]);
        if (!existingBooking) {
            return res.status(404).json({ error: 'Booking not found' });
        }
        if (!canAccessOwned({ id: req.user.id, scopes: req.scopes }, existingBooking.user_id, 'bookings')) {
            return res.status(403).json({ error: 'Access denied' });
        }

        // Allowlist only. Owners may never touch status, total_amount,
        // user_id, package_id or passengers (price-bearing fields);
        // bookings-scope admins may additionally set status/travel_date
        // and, when confirming a custom-priced booking, total_amount.
        const isAdmin = hasScope(req.scopes, 'bookings');
        const allowedFields = isAdmin
            ? ['special_requests', 'contact_email', 'contact_phone', 'passenger_details', 'travel_date', 'status', 'total_amount']
            : ['special_requests', 'contact_email', 'contact_phone', 'passenger_details'];
        const updates: Record<string, any> = {};
        for (const field of allowedFields) {
            if (body[field] !== undefined) updates[field] = body[field];
        }
        // Type validation for every allowlisted field: raw client
        // values (objects, arrays, numbers where strings belong) must
        // never reach the database.
        if (updates.special_requests !== undefined &&
            updates.special_requests !== null &&
            cleanString(updates.special_requests, 2000, false) === null) {
            return res.status(400).json({ error: 'Invalid special_requests' });
        }
        if (updates.contact_email !== undefined) {
            if (updates.contact_email === null || updates.contact_email === '') {
                updates.contact_email = null;
            } else if (!isEmail(updates.contact_email)) {
                return res.status(400).json({ error: 'Invalid contact_email' });
            }
        }
        if (updates.contact_phone !== undefined &&
            updates.contact_phone !== null &&
            cleanString(updates.contact_phone, 30, false) === null) {
            return res.status(400).json({ error: 'Invalid contact_phone' });
        }
        if (updates.passenger_details !== undefined &&
            (!Array.isArray(updates.passenger_details) || updates.passenger_details.length > 20 ||
             updates.passenger_details.some((p: any) => !p || typeof p !== 'object' || Array.isArray(p)))) {
            return res.status(400).json({ error: 'Invalid passenger_details' });
        }
        if (updates.status !== undefined &&
            !['PENDING', 'CONFIRMED', 'PAID', 'CANCELLED', 'COMPLETED'].includes(updates.status)) {
            return res.status(400).json({ error: 'Invalid status' });
        }
        if (updates.travel_date !== undefined) {
            if (updates.travel_date !== null &&
                (typeof updates.travel_date !== 'string' || Number.isNaN(Date.parse(updates.travel_date)))) {
                return res.status(400).json({ error: 'Invalid travel_date' });
            }
            updates.travel_date = updates.travel_date
                ? new Date(updates.travel_date).toISOString().slice(0, 10) : null;
        }
        if (updates.total_amount !== undefined) {
            const amount = updates.total_amount;
            if (typeof amount !== 'number' || !Number.isFinite(amount) ||
                amount <= 0 || amount > 100_000_000) {
                return res.status(400).json({ error: 'total_amount must be a positive amount' });
            }
            if (!isCustomPricedBooking(existingBooking)) {
                return res.status(400).json({
                    error: 'Package booking prices come from the package and cannot be changed here',
                });
            }
            const resultingStatus = updates.status ?? existingBooking.status;
            if (resultingStatus !== 'CONFIRMED') {
                return res.status(400).json({
                    error: 'total_amount can only be set when confirming a custom booking',
                });
            }
        }
        // Confirming a legacy 'package' row with no package_id (client
        // priced) reclassifies it as custom, which is what makes it
        // payable after admin review (see bookingRules.ts).
        if (isAdmin && updates.status === 'CONFIRMED' &&
            existingBooking.booking_type === 'package' && !existingBooking.package_id) {
            updates.booking_type = 'custom';
        }
        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'No editable fields provided' });
        }

        const { clause, params } = buildUpdate(updates);
        await execute(`UPDATE bookings SET ${clause} WHERE id = ?`, [...params, id]);
        const data = await queryOne('SELECT * FROM bookings WHERE id = ?', [id]);

        res.json({
            success: true,
            booking: normalizeRow(data),
            message: 'Booking updated successfully'
        });
    } catch (error: any) {
        console.error('Update booking error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// DELETE /api/bookings/:id - Cancel booking
router.delete('/:id', requireAuth, async (req: Request, res: Response) => {
    try {
        const id = String(req.params.id);
        const existingBooking = await queryOne('SELECT * FROM bookings WHERE id = ? LIMIT 1', [id]);
        if (!existingBooking) {
            return res.status(404).json({ error: 'Booking not found' });
        }
        if (!canAccessOwned({ id: req.user.id, scopes: req.scopes }, existingBooking.user_id, 'bookings')) {
            return res.status(403).json({ error: 'Access denied' });
        }
        if (!hasScope(req.scopes, 'bookings') && ['PAID', 'COMPLETED'].includes(existingBooking.status)) {
            return res.status(400).json({ error: 'Paid or completed bookings cannot be cancelled online; contact support' });
        }

        await execute("UPDATE bookings SET status = 'CANCELLED' WHERE id = ?", [id]);
        const data = await queryOne('SELECT * FROM bookings WHERE id = ?', [id]);

        res.json({
            success: true,
            message: 'Booking cancelled successfully',
            booking: normalizeRow(data)
        });
    } catch (error: any) {
        console.error('Cancel booking error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/bookings/:id/payment - Initialize payment for booking
router.post('/:id/payment', requireAuth, async (req: Request, res: Response) => {
    try {
        const id = String(req.params.id);
        const booking = await getBookingById(id);
        if (!booking) {
            return res.status(404).json({ error: 'Booking not found' });
        }
        // Owner only, not even a bookings-scope admin pays for another user.
        if (!isOwner(req.user.id, booking.user_id)) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const result = await initializeBookingPayment({
            bookingId: id,
            userId: req.user.id,
            email: req.user.email,
            callbackUrl: `${process.env.CLIENT_URL}/booking/confirm/${id}`,
        });
        if (!result.ok) {
            return res.status(result.status).json({ error: result.error });
        }

        res.json({
            success: true,
            payment: {
                reference: result.reference,
                authorization_url: result.authorization_url,
                access_code: result.access_code
            }
        });
    } catch (error: any) {
        console.error('Payment initialization error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
