import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import api from '../../../services/api';

const ResetPassword = () => {
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token') || '';
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [done, setDone] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (password.length < 8) {
            setError('Password must be at least 8 characters.');
            return;
        }
        if (password !== confirmPassword) {
            setError('Passwords do not match.');
            return;
        }
        setLoading(true);
        try {
            await api.post('/auth/reset-password', { token, password });
            setDone(true);
        } catch {
            setError('This reset link is invalid or has expired. Request a new one and try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen pt-32 pb-16 px-4 flex justify-center bg-slate-50">
            <div className="w-full max-w-md">
                <h1 className="font-heading text-3xl font-bold text-slate-900 text-center">Set a new password</h1>
                <div className="mt-8 bg-white py-8 px-4 shadow-xl rounded-xl sm:px-10 border-t-4 border-brand-skyblue">
                    {done ? (
                        <div role="status" className="text-center">
                            <p className="text-sm text-slate-700">Your password has been updated.</p>
                            <Link to="/login" className="mt-6 inline-block font-medium text-brand-skyblue hover:underline">
                                Sign in with your new password
                            </Link>
                        </div>
                    ) : !token ? (
                        <div role="alert" className="text-center">
                            <p className="text-sm text-slate-700">This reset link is missing its token. Request a new link.</p>
                            <Link to="/forgot-password" className="mt-6 inline-block font-medium text-brand-skyblue hover:underline">
                                Request a reset link
                            </Link>
                        </div>
                    ) : (
                        <form className="space-y-6" onSubmit={handleSubmit}>
                            {error && (
                                <div role="alert" className="bg-red-50 border-l-4 border-red-500 p-4 rounded-md">
                                    <p className="text-sm text-red-700">{error}</p>
                                </div>
                            )}
                            {[
                                { id: 'reset-password', label: 'New password', value: password, set: setPassword },
                                { id: 'reset-confirm-password', label: 'Confirm new password', value: confirmPassword, set: setConfirmPassword },
                            ].map((field) => (
                                <div key={field.id}>
                                    <label htmlFor={field.id} className="block text-sm font-medium text-gray-700">{field.label}</label>
                                    <div className="mt-1 relative rounded-md shadow-sm">
                                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                            <Lock className="h-5 w-5 text-gray-400" />
                                        </div>
                                        <input
                                            id={field.id}
                                            name={field.id}
                                            type="password"
                                            autoComplete="new-password"
                                            required
                                            minLength={8}
                                            value={field.value}
                                            onChange={(e) => field.set(e.target.value)}
                                            className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-brand-skyblue focus:border-brand-skyblue sm:text-sm"
                                            placeholder="Min 8 characters"
                                        />
                                    </div>
                                </div>
                            ))}
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full flex justify-center py-2.5 px-4 rounded-full shadow-sm text-sm font-medium text-white bg-brand-orange hover:bg-[#d67a1f] disabled:opacity-60"
                            >
                                {loading ? 'Updating...' : 'Update password'}
                            </button>
                            <p className="text-center text-sm">
                                <Link to="/login" className="font-medium text-brand-skyblue hover:underline">Back to sign in</Link>
                            </p>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ResetPassword;
