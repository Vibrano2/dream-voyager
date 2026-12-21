import { useEffect, useState } from 'react';
import api from '../../../services/api';

interface Inquiry {
    id: string;
    type: string;
    name: string;
    email: string;
    phone?: string;
    subject?: string;
    message: string;
    details?: Record<string, string>;
    status: 'NEW' | 'CONTACTED' | 'CLOSED';
    created_at: string;
}

const statusStyles: Record<string, string> = {
    NEW: 'bg-yellow-100 text-yellow-700',
    CONTACTED: 'bg-blue-100 text-blue-700',
    CLOSED: 'bg-slate-100 text-slate-600'
};

const AdminInquiries = () => {
    const [inquiries, setInquiries] = useState<Inquiry[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [statusFilter, setStatusFilter] = useState('');

    const fetchInquiries = async () => {
        setLoading(true);
        setError('');
        try {
            const res = await api.get('/admin/inquiries', {
                params: statusFilter ? { status: statusFilter } : {}
            });
            setInquiries(res.data || []);
        } catch (err) {
            console.error('Failed to fetch inquiries', err);
            setError('Could not load inquiries. If this is a fresh deploy, run the inquiries migration first.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchInquiries();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [statusFilter]);

    const updateStatus = async (id: string, status: Inquiry['status']) => {
        try {
            await api.put(`/admin/inquiries/${id}`, { status });
            setInquiries(prev => prev.map(item => item.id === id ? { ...item, status } : item));
        } catch (err) {
            console.error('Failed to update inquiry', err);
            alert('Failed to update inquiry status');
        }
    };

    return (
        <div>
            <div className="flex items-center justify-between mb-6">
                <p className="text-slate-500 text-sm">Corporate, insurance and support leads from the website.</p>
                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                >
                    <option value="">All statuses</option>
                    <option value="NEW">New</option>
                    <option value="CONTACTED">Contacted</option>
                    <option value="CLOSED">Closed</option>
                </select>
            </div>

            {loading ? (
                <div className="bg-white rounded-xl p-10 text-center text-slate-500 border border-slate-100">Loading inquiries...</div>
            ) : error ? (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-6 text-sm">{error}</div>
            ) : inquiries.length === 0 ? (
                <div className="bg-white rounded-xl p-10 text-center border border-slate-100">
                    <h3 className="font-bold text-slate-700">No inquiries yet</h3>
                    <p className="text-slate-500 text-sm mt-2">Website form submissions will appear here.</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {inquiries.map((inquiry) => (
                        <div key={inquiry.id} className="bg-white rounded-xl shadow-sm border border-slate-100 p-5">
                            <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
                                <div>
                                    <p className="font-bold text-slate-800">
                                        {inquiry.subject || `${inquiry.type} inquiry`}
                                    </p>
                                    <p className="text-sm text-slate-500">
                                        {inquiry.name} •{' '}
                                        <a href={`mailto:${inquiry.email}`} className="text-brand-skyblue hover:underline">{inquiry.email}</a>
                                        {inquiry.phone && <> • {inquiry.phone}</>}
                                        {' • '}{new Date(inquiry.created_at).toLocaleString()}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="px-2 py-1 rounded-full text-xs font-bold uppercase bg-slate-100 text-slate-600">{inquiry.type}</span>
                                    <span className={`px-2 py-1 rounded-full text-xs font-bold uppercase ${statusStyles[inquiry.status]}`}>{inquiry.status}</span>
                                    <select
                                        value={inquiry.status}
                                        onChange={(e) => updateStatus(inquiry.id, e.target.value as Inquiry['status'])}
                                        className="px-2 py-1 border border-slate-200 rounded-lg text-xs bg-white"
                                    >
                                        <option value="NEW">New</option>
                                        <option value="CONTACTED">Contacted</option>
                                        <option value="CLOSED">Closed</option>
                                    </select>
                                </div>
                            </div>
                            <p className="text-slate-600 text-sm whitespace-pre-wrap">{inquiry.message}</p>
                            {inquiry.details && Object.keys(inquiry.details).length > 0 && (
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {Object.entries(inquiry.details).map(([key, value]) => (
                                        <span key={key} className="px-2 py-1 bg-slate-50 border border-slate-100 rounded-lg text-xs text-slate-600">
                                            <strong>{key}:</strong> {value}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default AdminInquiries;
