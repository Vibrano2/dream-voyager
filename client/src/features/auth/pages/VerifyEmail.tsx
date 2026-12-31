import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../../../services/api';

type Status = 'verifying' | 'success' | 'error' | 'missing';

const VerifyEmail = () => {
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token') || '';
    const [status, setStatus] = useState<Status>(token ? 'verifying' : 'missing');
    const started = useRef(false);

    useEffect(() => {
        if (!token || started.current) return;
        started.current = true;
        api.post('/auth/verify-email', { token })
            .then(() => setStatus('success'))
            .catch(() => setStatus('error'));
    }, [token]);

    return (
        <div className="min-h-screen pt-32 pb-16 px-4 flex justify-center bg-slate-50">
            <div className="w-full max-w-md text-center">
                <h1 className="font-heading text-3xl font-bold text-slate-900">Verify your email</h1>
                <div className="mt-8 bg-white py-8 px-4 shadow-xl rounded-xl sm:px-10 border-t-4 border-brand-skyblue">
                    {status === 'verifying' && <p role="status" className="text-sm text-slate-700">Verifying your email...</p>}
                    {status === 'success' && (
                        <p role="status" className="text-sm text-slate-700">Your email has been verified. You can now sign in.</p>
                    )}
                    {status === 'error' && (
                        <p role="alert" className="text-sm text-slate-700">
                            This verification link is invalid or has expired. Sign in and request a new verification email if needed.
                        </p>
                    )}
                    {status === 'missing' && (
                        <p role="alert" className="text-sm text-slate-700">This verification link is missing its token.</p>
                    )}
                    <Link to="/login" className="mt-6 inline-block font-medium text-brand-skyblue hover:underline">
                        Go to sign in
                    </Link>
                </div>
            </div>
        </div>
    );
};

export default VerifyEmail;
