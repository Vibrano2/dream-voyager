import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import api from '../../../services/api';

const ForgotPassword = () => {
    const [email, setEmail] = useState('');
    const [sent, setSent] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            await api.post('/auth/forgot-password', { email });
            setSent(true);
        } catch {
            setError('We could not send a reset link right now. Please try again later.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen pt-32 pb-16 px-4 flex justify-center bg-slate-50">
            <div className="w-full max-w-md">
                <h1 className="font-heading text-3xl font-bold text-slate-900 text-center">Forgot your password?</h1>
                <p className="mt-2 text-sm text-slate-600 text-center">
                    Enter your account email and we will send a reset link if an account exists for it.
                </p>
                <div className="mt-8 bg-white py-8 px-4 shadow-xl rounded-xl sm:px-10 border-t-4 border-brand-skyblue">
                    {sent ? (
                        <div role="status" className="text-center">
                            <p className="text-sm text-slate-700">
                                If an account exists for that email, a reset link has been sent. Check your inbox and spam folder.
                            </p>
                            <Link to="/login" className="mt-6 inline-block font-medium text-brand-skyblue hover:underline">
                                Back to sign in
                            </Link>
                        </div>
                    ) : (
                        <form className="space-y-6" onSubmit={handleSubmit}>
                            {error && (
                                <div role="alert" className="bg-red-50 border-l-4 border-red-500 p-4 rounded-md">
                                    <p className="text-sm text-red-700">{error}</p>
                                </div>
                            )}
                            <div>
                                <label htmlFor="forgot-email" className="block text-sm font-medium text-gray-700">Email address</label>
                                <div className="mt-1 relative rounded-md shadow-sm">
                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                        <Mail className="h-5 w-5 text-gray-400" />
                                    </div>
                                    <input
                                        id="forgot-email"
                                        name="email"
                                        type="email"
                                        autoComplete="email"
                                        required
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-brand-skyblue focus:border-brand-skyblue sm:text-sm"
                                        placeholder="you@example.com"
                                    />
                                </div>
                            </div>
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full flex justify-center py-2.5 px-4 rounded-full shadow-sm text-sm font-medium text-white bg-brand-orange hover:bg-[#d67a1f] disabled:opacity-60"
                            >
                                {loading ? 'Sending...' : 'Send reset link'}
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

export default ForgotPassword;
