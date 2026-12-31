import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { CheckCircle, Clock, Download, Home, Calendar } from 'lucide-react';
import api from '../../../services/api';

interface Booking {
    id: string;
    booking_reference: string;
    booking_type?: string;
    status: string;
    travel_date?: string;
    passengers?: number;
    total_amount: number;
    currency?: string;
    packages?: { title?: string; location?: string } | null;
}

const BookingConfirmation = () => {
    const { bookingId } = useParams();
    const navigate = useNavigate();
    const [booking, setBooking] = useState<Booking | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const res = await api.get(`/bookings/${bookingId}`);
                if (!cancelled) setBooking(res.data);
            } catch (err) {
                console.error('Failed to load booking', err);
                if (!cancelled) setError('We could not load this booking. It may not exist, or you may need to log in.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [bookingId]);

    const isPaid = booking?.status === 'PAID' || booking?.status === 'COMPLETED';
    const isConfirmed = isPaid || booking?.status === 'CONFIRMED';

    const downloadReceipt = () => {
        if (!booking) return;
        const lines = [
            'Dream Voyager, Booking Receipt',
            '================================',
            `Booking reference: ${booking.booking_reference}`,
            `Status: ${booking.status}`,
            `Package: ${booking.packages?.title || booking.booking_type || 'Trip booking'}`,
            booking.packages?.location ? `Location: ${booking.packages.location}` : '',
            booking.travel_date ? `Travel date: ${new Date(booking.travel_date).toLocaleDateString()}` : '',
            booking.passengers ? `Passengers: ${booking.passengers}` : '',
            `Total: ${booking.currency || 'NGN'} ${Number(booking.total_amount || 0).toLocaleString()}`,
            '',
            'Questions? info@dreamvoyagerg.com | +234 9011 283 505'
        ].filter(Boolean).join('\n');

        const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `dream-voyager-${booking.booking_reference}.txt`;
        link.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 flex items-center justify-center px-4 py-12">
            <div className="max-w-2xl w-full">
                {loading ? (
                    <div className="text-center text-slate-500 py-20">Loading your booking...</div>
                ) : error || !booking ? (
                    <div className="bg-white rounded-2xl shadow-lg p-8 text-center">
                        <h1 className="text-2xl font-bold text-slate-800 mb-3">Booking not found</h1>
                        <p className="text-slate-600 mb-6">{error}</p>
                        <button
                            onClick={() => navigate('/my-bookings')}
                            className="bg-blue-600 text-white py-3 px-6 rounded-lg hover:bg-blue-700 transition-colors font-medium"
                        >
                            Go to My Bookings
                        </button>
                    </div>
                ) : (
                    <>
                        <div className="text-center mb-8">
                            <div className="inline-block p-4 bg-green-100 rounded-full mb-4">
                                {isConfirmed
                                    ? <CheckCircle className="text-green-600" size={64} />
                                    : <Clock className="text-amber-600" size={64} />}
                            </div>
                            <h1 className="text-4xl font-bold text-slate-800 mb-2">
                                {isPaid ? 'Payment Successful!' : isConfirmed ? 'Booking Confirmed' : 'Booking Received'}
                            </h1>
                            <p className="text-lg text-slate-600">
                                {isPaid
                                    ? 'Your booking is confirmed and paid.'
                                    : isConfirmed
                                        ? 'Your booking is confirmed, complete payment from My Bookings to finalize.'
                                        : 'Our team will review your request and confirm the final price before payment.'}
                            </p>
                        </div>

                        <div className="bg-white rounded-2xl shadow-lg p-8 mb-6">
                            <div className="text-center mb-6">
                                <p className="text-sm text-slate-500 mb-2">Booking Reference</p>
                                <p className="text-3xl font-bold text-blue-600 tracking-wider">
                                    {booking.booking_reference}
                                </p>
                                <p className="text-sm text-slate-500 mt-2">
                                    {booking.packages?.title || booking.booking_type || 'Trip booking'}
                                    {booking.travel_date && <> • {new Date(booking.travel_date).toLocaleDateString()}</>}
                                    {' • '}₦{Number(booking.total_amount || 0).toLocaleString()}
                                    {' • '}<span className="font-bold uppercase">{booking.status}</span>
                                </p>
                            </div>

                            <div className="border-t border-slate-200 pt-6">
                                <h3 className="font-semibold text-slate-800 mb-4">What's Next?</h3>
                                <div className="space-y-3 text-sm text-slate-600">
                                    <div className="flex items-start gap-3">
                                        <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                                            <span className="text-blue-600 font-bold text-xs">1</span>
                                        </div>
                                        <p>Keep your booking reference safe. Our team will confirm the next steps for this booking, and you can check its status in My Bookings.</p>
                                    </div>
                                    <div className="flex items-start gap-3">
                                        <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                                            <span className="text-blue-600 font-bold text-xs">2</span>
                                        </div>
                                        <p>Our team will confirm availability and the final details with the supplier before any travel documents or itinerary are issued.</p>
                                    </div>
                                    <div className="flex items-start gap-3">
                                        <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                                            <span className="text-blue-600 font-bold text-xs">3</span>
                                        </div>
                                        <p>You can view and manage your booking anytime from the "My Bookings" page.</p>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-6 p-4 bg-blue-50 rounded-lg">
                                <p className="text-sm text-blue-800">
                                    <strong>Need Help?</strong> Contact our support team at info@dreamvoyagerg.com or call +234 9011 283 505
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <button
                                onClick={() => navigate('/my-bookings')}
                                className="flex items-center justify-center gap-2 bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 transition-colors font-medium"
                            >
                                <Calendar size={20} />
                                My Bookings
                            </button>
                            <button
                                onClick={downloadReceipt}
                                className="flex items-center justify-center gap-2 bg-white text-slate-700 border border-slate-200 py-3 rounded-lg hover:bg-slate-50 transition-colors font-medium"
                            >
                                <Download size={20} />
                                Download Receipt
                            </button>
                            <button
                                onClick={() => navigate('/')}
                                className="flex items-center justify-center gap-2 bg-white text-slate-700 border border-slate-200 py-3 rounded-lg hover:bg-slate-50 transition-colors font-medium"
                            >
                                <Home size={20} />
                                Go Home
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default BookingConfirmation;
