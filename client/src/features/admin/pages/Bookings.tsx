import { Fragment, useState, useEffect } from 'react';
import { Eye } from 'lucide-react';
import api from '../../../services/api';

const AdminBookings = () => {
    const [bookings, setBookings] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [expandedId, setExpandedId] = useState<string | null>(null);

    useEffect(() => {
        fetchBookings();
    }, []);

    const fetchBookings = async () => {
        try {
            const res = await api.get('/admin/bookings');
            setBookings(res.data);
        } catch (error) {
            console.error('Failed to fetch bookings', error);
            // alert('Failed to fetch bookings');
        } finally {
            setLoading(false);
        }
    };

    const updateStatus = async (id: string, newStatus: string) => {
        try {
            await api.put(`/admin/bookings/${id}`, { status: newStatus });
            fetchBookings(); // Refresh list
        } catch (error) {
            console.error('Update failed', error);
        }
    };

    if (loading) return <div>Loading bookings...</div>;

    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="overflow-x-auto">
                <table className="w-full text-left">
                    <thead className="bg-slate-50">
                        <tr>
                            <th className="px-6 py-4 font-semibold text-slate-600 text-sm">Reference</th>
                            <th className="px-6 py-4 font-semibold text-slate-600 text-sm">Customer</th>
                            <th className="px-6 py-4 font-semibold text-slate-600 text-sm">Package</th>
                            <th className="px-6 py-4 font-semibold text-slate-600 text-sm">Amount</th>
                            <th className="px-6 py-4 font-semibold text-slate-600 text-sm">Status</th>
                            <th className="px-6 py-4 font-semibold text-slate-600 text-sm">Date</th>
                            <th className="px-6 py-4 font-semibold text-slate-600 text-sm text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {bookings.map((booking) => (
                            <Fragment key={booking.id}>
                            <tr className="hover:bg-slate-50 transition-colors">
                                <td className="px-6 py-4 font-medium text-slate-900">{booking.booking_reference}</td>
                                <td className="px-6 py-4 text-slate-600">
                                    <div className="font-medium text-slate-900">{booking.profiles?.full_name || 'Unknown'}</div>
                                    <div className="text-xs text-slate-500">{booking.profiles?.email}</div>
                                </td>
                                <td className="px-6 py-4 text-slate-600">
                                    {booking.packages?.title ||
                                        (booking.booking_type === 'consultation' ? 'Travel Consultation' :
                                            booking.booking_type === 'flight' ? 'Flight Booking' :
                                                booking.booking_type === 'visa' ? 'Visa Assistance' :
                                                    'Custom Booking')}
                                </td>
                                <td className="px-6 py-4 font-medium text-slate-900">
                                    {booking.total_amount === 0 ? <span className="text-green-600">Free</span> : `₦${booking.total_amount?.toLocaleString()}`}
                                </td>
                                <td className="px-6 py-4">
                                    <select
                                        value={booking.status}
                                        onChange={(e) => updateStatus(booking.id, e.target.value)}
                                        className={`px-3 py-1 rounded-full text-xs font-bold border-none focus:ring-2 focus:ring-slate-200 cursor-pointer ${booking.status === 'CONFIRMED' || booking.status === 'PAID' ? 'bg-green-100 text-green-700' :
                                            booking.status === 'PENDING' ? 'bg-yellow-100 text-yellow-700' :
                                                'bg-red-100 text-red-700'
                                            }`}
                                    >
                                        <option value="PENDING">PENDING</option>
                                        <option value="CONFIRMED">CONFIRMED</option>
                                        <option value="PAID">PAID</option>
                                        <option value="CANCELLED">CANCELLED</option>
                                        <option value="COMPLETED">COMPLETED</option>
                                    </select>
                                </td>
                                <td className="px-6 py-4 text-slate-500 text-sm">{new Date(booking.created_at).toLocaleDateString()}</td>
                                <td className="px-6 py-4 text-right">
                                    <div className="flex items-center justify-end gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setExpandedId(expandedId === booking.id ? null : booking.id)}
                                            aria-expanded={expandedId === booking.id}
                                            aria-label={`View details for booking ${booking.booking_reference || booking.id}`}
                                            className="p-2 text-slate-400 hover:text-brand-skyblue hover:bg-brand-pale-aqua rounded-lg transition-colors"
                                            title="View Details"
                                        >
                                            <Eye size={18} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                            {expandedId === booking.id && (
                                <tr className="bg-slate-50">
                                    <td colSpan={7} className="px-6 py-4 text-sm text-slate-600">
                                        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                            <div><dt className="text-xs text-slate-500">Reference</dt><dd className="font-medium text-slate-800 break-all">{booking.booking_reference || booking.id}</dd></div>
                                            <div><dt className="text-xs text-slate-500">Customer</dt><dd className="font-medium text-slate-800 break-words">{booking.profiles?.full_name || 'Unknown'}{booking.profiles?.email ? ` (${booking.profiles.email})` : ''}</dd></div>
                                            <div><dt className="text-xs text-slate-500">Package / type</dt><dd className="font-medium text-slate-800">{booking.packages?.title || booking.booking_type || 'Custom booking'}</dd></div>
                                            <div><dt className="text-xs text-slate-500">Travel date</dt><dd className="font-medium text-slate-800">{booking.travel_date ? new Date(booking.travel_date).toLocaleDateString() : 'To be confirmed'}</dd></div>
                                            <div><dt className="text-xs text-slate-500">Passengers</dt><dd className="font-medium text-slate-800">{booking.passengers ?? 'Not set'}</dd></div>
                                            <div><dt className="text-xs text-slate-500">Amount / status</dt><dd className="font-medium text-slate-800">₦{Number(booking.total_amount || 0).toLocaleString()} / {booking.status}</dd></div>
                                            {(booking.contact_email || booking.contact_phone) && (
                                                <div><dt className="text-xs text-slate-500">Contact</dt><dd className="font-medium text-slate-800 break-all">{[booking.contact_email, booking.contact_phone].filter(Boolean).join(' / ')}</dd></div>
                                            )}
                                            {booking.special_requests && (
                                                <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Special requests</dt><dd className="font-medium text-slate-800 break-words">{booking.special_requests}</dd></div>
                                            )}
                                        </dl>
                                    </td>
                                </tr>
                            )}
                            </Fragment>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default AdminBookings;
