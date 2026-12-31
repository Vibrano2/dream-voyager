import { Link } from 'react-router-dom';

const NotFound = () => (
    <div className="min-h-screen pt-32 pb-16 px-4 flex justify-center bg-slate-50">
        <div className="w-full max-w-lg text-center">
            <p className="text-sm font-bold tracking-widest text-brand-orange">404</p>
            <h1 className="font-heading text-4xl font-bold text-slate-900 mt-2">Page not found</h1>
            <p className="mt-3 text-slate-600">The page you are looking for does not exist or may have moved.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link to="/" className="px-6 py-3 rounded-full bg-brand-orange text-white font-semibold hover:bg-[#d67a1f]">
                    Go home
                </Link>
                <Link to="/packages" className="px-6 py-3 rounded-full border border-brand-skyblue text-brand-skyblue font-semibold bg-white hover:bg-brand-aqua/50">
                    Browse packages
                </Link>
            </div>
        </div>
    </div>
);

export default NotFound;
