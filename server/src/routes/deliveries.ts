import { Router } from 'express';
import { query, queryOne, execute, normalizeRow } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { parsePagination } from '../utils/validate.js';

const router = Router();

// A delivery is downloadable only while available and unexpired.
export const deliveryDownloadError = (
    delivery: any,
    nowMs: number = Date.now()
): string | null => {
    if (!delivery) return 'Delivery not found or access denied';
    if (delivery.status !== 'available') return 'This delivery is no longer available';
    if (delivery.expires_at && new Date(delivery.expires_at).getTime() <= nowMs) {
        return 'This delivery has expired';
    }
    return null;
};

// Get user's deliveries (nested booking + package title, as before)
router.get('/my-deliveries', requireAuth, async (req: any, res) => {
    try {
        const { limit, offset } = parsePagination(req);
        const rows = await query(
            `SELECT d.*, b.booking_reference AS bk_reference, p.title AS pkg_title
             FROM deliveries d
             LEFT JOIN bookings b ON b.id = d.booking_id
             LEFT JOIN packages p ON p.id = b.package_id
             WHERE d.user_id = ?
             ORDER BY d.created_at DESC LIMIT ${limit} OFFSET ${offset}`,
            [req.user.id]
        );
        const data = rows.map((row: any) => {
            const { bk_reference, pkg_title, ...delivery } = row;
            return {
                ...normalizeRow(delivery),
                bookings: bk_reference !== null && bk_reference !== undefined ? {
                    booking_reference: bk_reference,
                    packages: pkg_title ? { title: pkg_title } : null,
                } : null,
            };
        });
        res.json(data);
    } catch (error: any) {
        console.error('Deliveries error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// "Download" delivery: verify ownership, count it, return the stored URL.
// (Private-file signed URLs remain future work, as before.)
router.get('/download/:id', requireAuth, async (req: any, res) => {
    try {
        const delivery = await queryOne(
            'SELECT * FROM deliveries WHERE id = ? AND user_id = ? LIMIT 1',
            [req.params.id, req.user.id]
        );
        if (!delivery) {
            return res.status(404).json({ error: 'Delivery not found or access denied' });
        }
        const downloadError = deliveryDownloadError(delivery);
        if (downloadError) {
            return res.status(410).json({ error: downloadError });
        }

        await execute(
            'UPDATE deliveries SET download_count = download_count + 1 WHERE id = ? AND user_id = ?',
            [req.params.id, req.user.id]
        );

        res.json({ downloadUrl: delivery.file_url });
    } catch (error: any) {
        console.error('Delivery download error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export const deliveriesRouter = router;
