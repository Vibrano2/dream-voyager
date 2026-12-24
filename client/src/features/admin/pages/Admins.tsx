import { useEffect, useState } from 'react';
import api from '../../../services/api';
import { useAuth } from '../../auth/context/AuthContext';

// Scoped multi-admin allocation (super only — server enforces).
// Allocate by email to an account that has already signed up.

const ALL_SCOPES = [
    { value: 'super', label: 'Super', hint: 'Full access, incl. allocating admins' },
    { value: 'support', label: 'Support', hint: 'Inquiries inbox' },
    { value: 'catalogue', label: 'Catalogue', hint: 'Packages + blogs' },
    { value: 'bookings', label: 'Bookings', hint: 'View/manage bookings + deliveries' },
    { value: 'finance', label: 'Finance', hint: 'Payments / revenue view' },
    { value: 'users', label: 'Users', hint: 'User management' },
    { value: 'settings', label: 'Settings', hint: 'Site settings' },
    { value: 'analytics', label: 'Analytics', hint: 'Dashboard stats (read-only)' },
];

interface Admin {
    id: string;
    email: string;
    full_name?: string | null;
    role: string;
    scopes: string[];
}

const ScopeCheckboxes = ({ value, onChange }: {
    value: string[];
    onChange: (scopes: string[]) => void;
}) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {ALL_SCOPES.map((scope) => (
            <label key={scope.value} className="flex items-start gap-2 text-sm text-slate-700">
                <input
                    type="checkbox"
                    className="mt-1"
                    checked={value.includes(scope.value)}
                    onChange={(e) => onChange(
                        e.target.checked
                            ? [...value, scope.value]
                            : value.filter((s) => s !== scope.value)
                    )}
                />
                <span>
                    <span className="font-medium">{scope.label}</span>
                    <span className="block text-xs text-slate-500">{scope.hint}</span>
                </span>
            </label>
        ))}
    </div>
);

const AdminAdmins = () => {
    const { user } = useAuth();
    const [admins, setAdmins] = useState<Admin[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [email, setEmail] = useState('');
    const [newScopes, setNewScopes] = useState<string[]>(['support']);
    const [editing, setEditing] = useState<Admin | null>(null);
    const [editScopes, setEditScopes] = useState<string[]>([]);
    const [saving, setSaving] = useState(false);

    const fetchAdmins = async () => {
        setLoading(true);
        setError('');
        try {
            const res = await api.get('/admin/admins');
            setAdmins(res.data.admins || []);
        } catch (err: any) {
            console.error('Failed to fetch admins', err);
            setError(err?.response?.data?.error ||
                'Could not load admins. If this is a fresh deploy, run the admin-scopes migration first.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAdmins();
    }, []);

    const allocate = async () => {
        if (!email.trim() || newScopes.length === 0) {
            alert('Enter an email and pick at least one scope');
            return;
        }
        setSaving(true);
        try {
            await api.post('/admin/admins', { email: email.trim(), scopes: newScopes });
            setEmail('');
            setNewScopes(['support']);
            await fetchAdmins();
        } catch (err: any) {
            alert(err?.response?.data?.error || 'Failed to allocate admin');
        } finally {
            setSaving(false);
        }
    };

    const saveEdit = async () => {
        if (!editing) return;
        if (editScopes.length === 0) {
            alert('Pick at least one scope, or use Revoke to remove admin access');
            return;
        }
        setSaving(true);
        try {
            await api.put(`/admin/admins/${editing.id}`, { scopes: editScopes });
            setEditing(null);
            await fetchAdmins();
        } catch (err: any) {
            alert(err?.response?.data?.error || 'Failed to update scopes');
        } finally {
            setSaving(false);
        }
    };

    const revoke = async (admin: Admin) => {
        if (!confirm(`Revoke admin access for ${admin.email}? They become a regular customer.`)) return;
        try {
            await api.delete(`/admin/admins/${admin.id}`);
            await fetchAdmins();
        } catch (err: any) {
            alert(err?.response?.data?.error || 'Failed to revoke admin');
        }
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
                <h3 className="font-bold text-lg mb-1">Allocate admin</h3>
                <p className="text-sm text-slate-500 mb-4">
                    The person must sign up first with this email — then allocate scopes here.
                    Every change is audit-logged.
                </p>
                <div className="flex flex-col gap-4">
                    <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="teammate@example.com"
                        className="border border-slate-200 rounded-lg px-4 py-2 max-w-md"
                    />
                    <ScopeCheckboxes value={newScopes} onChange={setNewScopes} />
                    <div>
                        <button
                            onClick={allocate}
                            disabled={saving}
                            className="bg-brand-skyblue text-white font-medium px-5 py-2 rounded-lg disabled:opacity-50"
                        >
                            {saving ? 'Saving...' : 'Allocate'}
                        </button>
                    </div>
                </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
                <h3 className="font-bold text-lg mb-4">Admins</h3>
                {loading ? (
                    <p className="text-slate-500">Loading admins...</p>
                ) : error ? (
                    <p className="text-red-600 text-sm">{error}</p>
                ) : admins.length === 0 ? (
                    <p className="text-slate-500">No admins yet.</p>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {admins.map((admin) => (
                            <div key={admin.id} className="py-4">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <p className="font-semibold text-slate-800">
                                            {admin.full_name || admin.email}
                                            {admin.id === user?.id && (
                                                <span className="ml-2 text-xs text-slate-400">(you)</span>
                                            )}
                                        </p>
                                        <p className="text-sm text-slate-500">{admin.email}</p>
                                        <div className="flex flex-wrap gap-1 mt-2">
                                            {admin.scopes.map((scope) => (
                                                <span
                                                    key={scope}
                                                    className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                                                        scope === 'super'
                                                            ? 'bg-purple-100 text-purple-700'
                                                            : 'bg-blue-100 text-blue-700'
                                                    }`}
                                                >
                                                    {scope}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={() => {
                                                setEditing(admin);
                                                setEditScopes(admin.scopes);
                                            }}
                                            className="text-sm border border-slate-200 px-4 py-2 rounded-lg hover:bg-slate-50"
                                        >
                                            Edit scopes
                                        </button>
                                        <button
                                            onClick={() => revoke(admin)}
                                            disabled={admin.id === user?.id}
                                            className="text-sm border border-red-200 text-red-600 px-4 py-2 rounded-lg hover:bg-red-50 disabled:opacity-40"
                                        >
                                            Revoke
                                        </button>
                                    </div>
                                </div>
                                {editing?.id === admin.id && (
                                    <div className="mt-4 border-t border-slate-100 pt-4">
                                        <ScopeCheckboxes value={editScopes} onChange={setEditScopes} />
                                        <div className="flex gap-2 mt-4">
                                            <button
                                                onClick={saveEdit}
                                                disabled={saving}
                                                className="bg-brand-skyblue text-white font-medium px-5 py-2 rounded-lg disabled:opacity-50"
                                            >
                                                {saving ? 'Saving...' : 'Save scopes'}
                                            </button>
                                            <button
                                                onClick={() => setEditing(null)}
                                                className="text-sm border border-slate-200 px-4 py-2 rounded-lg hover:bg-slate-50"
                                            >
                                                Cancel
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default AdminAdmins;
