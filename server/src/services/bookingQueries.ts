import { query, queryOne, normalizeRow } from '../config/db.js';

// Booking rows with the nested `packages` / `profiles` objects the
// frontend expects (the shape PostgREST embedded selects returned).

const BOOKING_SELECT = `
    SELECT b.*,
        p.id AS pkg_id, p.title AS pkg_title, p.description AS pkg_description,
        p.location AS pkg_location, p.duration AS pkg_duration, p.price AS pkg_price,
        p.image_url AS pkg_image_url, p.category AS pkg_category,
        p.inclusions AS pkg_inclusions, p.exclusions AS pkg_exclusions,
        u.id AS prof_id, u.full_name AS prof_full_name,
        u.email AS prof_email, u.phone AS prof_phone
    FROM bookings b
    LEFT JOIN packages p ON p.id = b.package_id
    LEFT JOIN profiles u ON u.id = b.user_id`;

export const shapeBooking = (row: any): any => {
    if (!row) return null;
    const {
        pkg_id, pkg_title, pkg_description, pkg_location, pkg_duration, pkg_price,
        pkg_image_url, pkg_category, pkg_inclusions, pkg_exclusions,
        prof_id, prof_full_name, prof_email, prof_phone,
        ...booking
    } = row;
    return {
        ...normalizeRow(booking),
        packages: pkg_id ? {
            id: pkg_id,
            title: pkg_title,
            description: pkg_description,
            location: pkg_location,
            duration: pkg_duration,
            price: pkg_price,
            image_url: pkg_image_url,
            category: pkg_category,
            inclusions: pkg_inclusions,
            exclusions: pkg_exclusions,
        } : null,
        profiles: prof_id ? {
            id: prof_id,
            full_name: prof_full_name,
            email: prof_email,
            phone: prof_phone,
        } : null,
    };
};

export const listBookings = async (
    userId: string | null,
    limit: number,
    offset: number
): Promise<any[]> => {
    const rows = userId
        ? await query(
            `${BOOKING_SELECT} WHERE b.user_id = ? ORDER BY b.created_at DESC LIMIT ${limit} OFFSET ${offset}`,
            [userId]
        )
        : await query(
            `${BOOKING_SELECT} ORDER BY b.created_at DESC LIMIT ${limit} OFFSET ${offset}`
        );
    return rows.map(shapeBooking);
};

export const getBookingById = async (id: string): Promise<any | null> => {
    const row = await queryOne(`${BOOKING_SELECT} WHERE b.id = ? LIMIT 1`, [id]);
    return shapeBooking(row);
};
