import { useState, useEffect } from 'react';
import { useAuth } from '../features/auth/context/AuthContext';
import { Package, Calendar, CreditCard, Download, FileText, Map, User } from 'lucide-react';
import api from '../services/api';

const Dashboard = () => {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState('bookings');
    const [bookings, setBookings] = useState<any[]>([]);
    const [payments, setPayments] = useState<any[]>([]);
    const [deliveries, setDeliveries] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setLoading(true);
            setLoadError('');
            try {
                const [bookingsRes, paymentsRes, deliveriesRes] = await Promise.allSettled([
                    api.get('/bookings'),
                    api.get('/payments/user'),
                    api.get('/deliveries/my-deliveries')
                ]);
                if (cancelled) return;
                if (bookingsRes.status === 'fulfilled') setBookings(bookingsRes.value.data || []);
                if (paymentsRes.status === 'fulfilled') setPayments(paymentsRes.value.data.payments || []);
                if (deliveriesRes.status === 'fulfilled') setDeliveries(deliveriesRes.value.data || []);
                if ([bookingsRes, paymentsRes, deliveriesRes].every(r => r.status === 'rejected')) {
                    setLoadError('We could not load your account data. Please refresh, or contact support if this persists.');
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, []);

    const handleDownload = async (id: string) => {
        try {
            const res = await api.get(`/deliveries/download/${id}`);
            if (res.data.downloadUrl) {
                window.open(res.data.downloadUrl, '_blank', 'noopener,noreferrer');
            }
        } catch (error) {
            console.error('Download failed', error);
            alert('Download failed. Please try again or contact support.');
        }
    };

    return (
        <div className="pt-24 pb-16 container mx-auto px-4 min-h-screen">
            <div className="flex flex-col md:flex-row gap-8">
                {/* Sidebar */}
                <div className="w-full md:w-64 flex-shrink-0">
                    <div className="bg-white rounded-2xl shadow-lg p-6 border border-slate-100">
                        <div className="flex flex-col items-center mb-6">
                            <div className="w-20 h-20 bg-brand-pale-aqua rounded-full flex items-center justify-center text-brand-skyblue text-2xl font-bold mb-3">
                                {user?.full_name?.charAt(0) || <User size={40} />}
                            </div>
                            <h2 className="font-bold text-lg text-center">{user?.full_name || 'User'}</h2>
                            <p className="text-sm text-slate-500 text-center break-all">{user?.email}</p>
                        </div>

                        <nav className="space-y-2">
                            <button
                                onClick={() => setActiveTab('bookings')}
                                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${activeTab === 'bookings' ? 'bg-brand-skyblue text-white shadow-md' : 'text-slate-600 hover:bg-slate-50'}`}
                            >
                                <Package size={18} /> My Bookings
                            </button>
                            <button
                                onClick={() => setActiveTab('deliveries')}
                                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${activeTab === 'deliveries' ? 'bg-brand-skyblue text-white shadow-md' : 'text-slate-600 hover:bg-slate-50'}`}
                            >
                                <Download size={18} /> Digital Deliveries
                            </button>
                            <button
                                onClick={() => setActiveTab('payments')}
                                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${activeTab === 'payments' ? 'bg-brand-skyblue text-white shadow-md' : 'text-slate-600 hover:bg-slate-50'}`}
                            >
                                <CreditCard size={18} /> Payments
                            </button>
                        </nav>
                    </div>
                </div>

                {/* Main Content */}
                <div className="flex-1 min-w-0">
                    <h1 className="text-2xl font-bold mb-6 capitalize">{activeTab.replace('-', ' ')}</h1>

                    {loadError && (
                        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 mb-4 text-sm">{loadError}</div>
                    )}
                    {loading && (
                        <div className="bg-white rounded-2xl p-8 text-center border border-slate-100 text-slate-500">Loading your account...</div>
                    )}

                    {!loading && activeTab === 'bookings' && (
                        <div className="space-y-4">
                            {bookings.length === 0 && (
                                <div className="bg-white rounded-2xl p-8 text-center border border-slate-100">
                                    <Package size={48} className="mx-auto text-slate-300 mb-4" />
                                    <h3 className="font-bold text-slate-700">No bookings yet</h3>
                                    <p className="text-slate-500 text-sm mt-2">When you book a trip, it will appear here.</p>
                                </div>
                            )}
                            {bookings.map((booking) => (
                                <div key={booking.id} className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col md:flex-row gap-4 hover:shadow-md transition-shadow">
                                    {booking.packages?.image_url && <img loading="lazy" decoding="async" src={booking.packages.image_url} alt={booking.packages?.title || 'Booking'} className="w-full md:w-32 h-32 object-cover rounded-xl" />}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
                                            <h3 className="font-bold text-lg min-w-0 break-words">{booking.packages?.title || `${booking.booking_type || 'Trip'} booking`} <span className="text-sm font-normal text-slate-400 break-all">{booking.booking_reference}</span></h3>
                                            <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${['CONFIRMED', 'PAID', 'COMPLETED'].includes(booking.status) ? 'bg-green-100 text-green-600' : booking.status === 'CANCELLED' ? 'bg-red-100 text-red-600' : 'bg-yellow-100 text-yellow-600'
                                                }`}>
                                                {booking.status}
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500 mb-4">
                                            <span className="flex items-center gap-1"><Calendar size={14} /> {booking.travel_date ? new Date(booking.travel_date).toLocaleDateString() : 'Date TBC'}</span>
                                            <span className="flex items-center gap-1"><CreditCard size={14} /> ₦{Number(booking.total_amount || 0).toLocaleString()}</span>
                                        </div>
                                        <a href="/my-bookings" className="text-brand-skyblue font-medium text-sm hover:underline">Manage booking</a>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {!loading && activeTab === 'deliveries' && (
                        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                            {loading ? (
                                <div className="p-8 text-center text-slate-500">Loading deliveries...</div>
                            ) : deliveries.length > 0 ? (
                                <div className="divide-y divide-slate-100">
                                    {deliveries.map((item) => (
                                        <div key={item.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 transition-colors">
                                            <div className="flex items-center gap-4 min-w-0">
                                                <div className="w-10 h-10 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-500">
                                                    {item.type === 'ticket' ? <FileText size={20} /> : <Map size={20} />}
                                                </div>
                                                <div className="min-w-0">
                                                    <h4 className="font-semibold text-slate-800 break-words">{item.title}</h4>
                                                    <p className="text-xs text-slate-500 uppercase">{item.type} • {new Date(item.created_at).toLocaleDateString()}</p>
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => handleDownload(item.id)}
                                                className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-medium transition-colors"
                                            >
                                                <Download size={16} /> Download
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="p-12 text-center">
                                    <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-400">
                                        <Download size={32} />
                                    </div>
                                    <h3 className="font-bold text-slate-700 mb-1">No digital items yet</h3>
                                    <p className="text-slate-500 text-sm">Tickets and itineraries will appear here after booking confirmation.</p>
                                </div>
                            )}
                        </div>
                    )}

                    {!loading && activeTab === 'payments' && (
                        payments.length === 0 ? (
                            <div className="bg-white rounded-2xl p-8 text-center border border-slate-100">
                                <CreditCard size={48} className="mx-auto text-slate-300 mb-4" />
                                <h3 className="font-bold text-slate-700">No payment history</h3>
                                <p className="text-slate-500 text-sm mt-2">Your recent transactions will appear here.</p>
                            </div>
                        ) : (
                            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden divide-y divide-slate-100">
                                {payments.map((payment) => (
                                    <div key={payment.id} className="p-4 flex flex-wrap items-center justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="font-semibold text-slate-800">₦{Number(payment.amount || 0).toLocaleString()}</p>
                                            <p className="text-xs text-slate-500 break-all">{payment.payment_reference} • {new Date(payment.created_at).toLocaleDateString()}</p>
                                        </div>
                                        <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${payment.status === 'SUCCESS' ? 'bg-green-100 text-green-600' : payment.status === 'FAILED' ? 'bg-red-100 text-red-600' : 'bg-yellow-100 text-yellow-600'}`}>
                                            {payment.status}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )
                    )}
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
