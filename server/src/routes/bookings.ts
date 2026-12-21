import express, { Request, Response } from 'express';
import supabase from '../config/supabase.js';
import { requireAuth } from '../middleware/auth.js';
import { sendBookingConfirmation } from '../services/emailService.js';
import { initializePayment, generatePaymentReference, ngnToKobo } from '../services/paystack.js';
import { bookingPayableError } from '../services/bookingRules.js';
import { isEmail, cleanString, parsePagination } from '../utils/validate.js';

const router = express.Router();

// Helper function to generate booking reference
const generateBookingReference = (): string => {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 999999);
    return `DV-${String(random).padStart(6, '0')}`;
};

// GET /api/bookings - Get all bookings for the logged in user (or all if admin)
router.get('/', requireAuth, async (req: Request, res: Response) => {
    try {
        let query = supabase
            .from('bookings')
            .select(`
                *,
                packages (
                    id,
                    title,
                    description,
                    location,
                    price,
                    image_url,
                    category
                ),
                profiles (
                    id,
                    full_name,
                    email,
                    phone
                )
            `)
            .order('created_at', { ascending: false });

        // If not admin, only show own bookings
        if (req.role !== 'admin') {
            query = query.eq('user_id', req.user.id);
        }

        const { offset, rangeEnd } = parsePagination(req);
        const { data, error } = await query.range(offset, rangeEnd);

        if (error) throw error;
        res.json(data);
    } catch (error: any) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/bookings/:id - Get specific booking details
router.get('/:id', requireAuth, async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        const { data, error } = await supabase
            .from('bookings')
            .select(`
                *,
                packages (
                    id,
                    title,
                    description,
                    location,
                    duration,
                    price,
                    image_url,
                    category,
                    inclusions,
                    exclusions
                ),
                profiles (
                    id,
                    full_name,
                    email,
                    phone
                )
            `)
            .eq('id', id)
            .single();

        if (error) throw error;

        // Check if user owns this booking (unless admin)
        if (req.role !== 'admin' && data.user_id !== req.user.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        res.json(data);
    } catch (error: any) {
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
    } = req.body;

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

        let basePrice = 0;
        let totalAmount = 0;

        // 1. Validate package if package_id is provided
        if (package_id) {
            const { data: packageData, error: packageError } = await supabase
                .from('packages')
                .select('*')
                .eq('id', package_id)
                .single();

            if (packageError || !packageData) {
                return res.status(404).json({ error: 'Package not found' });
            }

            if (!packageData.available) {
                return res.status(400).json({ error: 'Package is not available' });
            }

            basePrice = packageData.price;
            totalAmount = basePrice * passengerCount;
        } else if (custom_price !== undefined || booking_type === 'consultation') {
            // For flights or custom bookings without a package, or free consultations
            // Custom prices are client-supplied estimates only. The booking
            // stays PENDING and cannot be paid until an admin confirms it
            // (see bookingRules.ts), at which point the price is reviewed.
            basePrice = Number(custom_price) || 0;
            if (booking_type !== 'consultation' && !(basePrice > 0)) {
                return res.status(400).json({ error: 'custom_price must be a positive amount' });
            }
            if (basePrice < 0 || basePrice > 100_000_000) {
                return res.status(400).json({ error: 'custom_price out of range' });
            }
            totalAmount = basePrice * passengerCount;
        } else {
            return res.status(400).json({ error: 'Either package_id or custom_price is required' });
        }

        // 3. Generate unique booking reference
        let bookingReference = generateBookingReference();

        // Ensure uniqueness
        let { data: existingBooking } = await supabase
            .from('bookings')
            .select('booking_reference')
            .eq('booking_reference', bookingReference)
            .single();

        while (existingBooking) {
            bookingReference = generateBookingReference();
            const check = await supabase
                .from('bookings')
                .select('booking_reference')
                .eq('booking_reference', bookingReference)
                .single();
            existingBooking = check.data;
        }

        // 4. Create Booking in DB
        const { data: booking, error: bookingError } = await supabase
            .from('bookings')
            .insert([
                {
                    booking_reference: bookingReference,
                    user_id: req.user.id,
                    package_id: package_id || null,
                    passengers: passengerCount,
                    travel_date,
                    total_amount: totalAmount,
                    currency: 'NGN',
                    status: 'PENDING',
                    passenger_details: passenger_details || [],
                    special_requests: special_requests || null,
                    contact_email,
                    contact_phone,
                    booking_type // Insert booking type
                }
            ])
            .select(`
                *,
                packages (
                    id,
                    title,
                    description,
                    location,
                    price,
                    image_url
                )
            `)
            .single();

        if (bookingError) throw bookingError;

        // 5. Send confirmation email
        const emailData = {
            id: booking.id,
            booking_reference: booking.booking_reference,
            package_title: booking.packages?.title || `${booking_type.charAt(0).toUpperCase() + booking_type.slice(1)} Booking`,
            travel_date: booking.travel_date,
            passengers: booking.passengers,
            total_amount: booking.total_amount
        };

        // Only ever email the account address — a client-supplied
        // contact_email would let anyone spam arbitrary inboxes.
        if (req.user.email) {
            await sendBookingConfirmation(req.user.email, { ...emailData, paid: false });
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
        const { id } = req.params;
        const body = req.body ?? {};

        // Get existing booking
        const { data: existingBooking, error: fetchError } = await supabase
            .from('bookings')
            .select('*')
            .eq('id', id)
            .single();

        if (fetchError || !existingBooking) {
            return res.status(404).json({ error: 'Booking not found' });
        }

        // Check permissions
        if (req.role !== 'admin' && existingBooking.user_id !== req.user.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        // Allowlist only. Owners may never touch status, total_amount,
        // user_id, package_id or passengers (price-bearing fields);
        // admins may additionally set status/travel_date.
        const isAdmin = req.role === 'admin';
        const allowedFields = isAdmin
            ? ['special_requests', 'contact_email', 'contact_phone', 'passenger_details', 'travel_date', 'status']
            : ['special_requests', 'contact_email', 'contact_phone', 'passenger_details'];
        const updates: Record<string, any> = {};
        for (const field of allowedFields) {
            if (body[field] !== undefined) updates[field] = body[field];
        }
        if (updates.status !== undefined &&
            !['PENDING', 'CONFIRMED', 'PAID', 'CANCELLED', 'COMPLETED'].includes(updates.status)) {
            return res.status(400).json({ error: 'Invalid status' });
        }
        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'No editable fields provided' });
        }

        const { data, error } = await supabase
            .from('bookings')
            .update(updates)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        res.json({
            success: true,
            booking: data,
            message: 'Booking updated successfully'
        });
    } catch (error: any) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// DELETE /api/bookings/:id - Cancel booking
router.delete('/:id', requireAuth, async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        // Get existing booking
        const { data: existingBooking, error: fetchError } = await supabase
            .from('bookings')
            .select('*')
            .eq('id', id)
            .single();

        if (fetchError || !existingBooking) {
            return res.status(404).json({ error: 'Booking not found' });
        }

        // Check permissions
        if (req.role !== 'admin' && existingBooking.user_id !== req.user.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        if (req.role !== 'admin' && ['PAID', 'COMPLETED'].includes(existingBooking.status)) {
            return res.status(400).json({ error: 'Paid or completed bookings cannot be cancelled online; contact support' });
        }

        // Update status to CANCELLED instead of deleting
        const { data, error } = await supabase
            .from('bookings')
            .update({ status: 'CANCELLED' })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        res.json({
            success: true,
            message: 'Booking cancelled successfully',
            booking: data
        });
    } catch (error: any) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/bookings/:id/payment - Initialize payment for booking
router.post('/:id/payment', requireAuth, async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        // Get booking details
        const { data: booking, error: bookingError } = await supabase
            .from('bookings')
            .select(`
                *,
                packages (
                    title
                )
            `)
            .eq('id', id)
            .single();

        if (bookingError || !booking) {
            return res.status(404).json({ error: 'Booking not found' });
        }

        // Check if user owns this booking
        if (booking.user_id !== req.user.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const payableError = bookingPayableError(booking);
        if (payableError) {
            return res.status(400).json({ error: payableError });
        }

        // Generate payment reference
        const paymentReference = generatePaymentReference();

        // Initialize Paystack payment
        const paymentData = await initializePayment({
            email: req.user.email,
            amount: ngnToKobo(booking.total_amount),
            reference: paymentReference,
            callback_url: `${process.env.CLIENT_URL}/booking/confirm/${id}`,
            metadata: {
                booking_id: booking.id,
                booking_reference: booking.booking_reference,
                package_title: booking.packages?.title,
                user_id: req.user.id
            }
        });

        // Store payment record
        await supabase.from('payments').insert([
            {
                booking_id: booking.id,
                user_id: req.user.id,
                amount: booking.total_amount,
                currency: 'NGN',
                payment_method: 'paystack',
                payment_reference: paymentReference,
                paystack_reference: paymentData.data.reference,
                status: 'PENDING',
                metadata: {
                    authorization_url: paymentData.data.authorization_url,
                    access_code: paymentData.data.access_code
                }
            }
        ]);

        res.json({
            success: true,
            payment: {
                reference: paymentReference,
                authorization_url: paymentData.data.authorization_url,
                access_code: paymentData.data.access_code
            }
        });
    } catch (error: any) {
        console.error('Payment initialization error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
