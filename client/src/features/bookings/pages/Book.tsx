import { useLocation, Navigate, Link } from 'react-router-dom';
import { isDemoPackageTitle } from '../../../services/packages';
import BookingForm from '../../../components/booking/BookingForm';

const Book = () => {
    const location = useLocation();
    const state = location.state as {
        packageId?: string;
        packageTitle?: string;
        packagePrice?: number;
        packageImage?: string;
        packageLocation?: string;
        bookingType?: 'package' | 'flight' | 'visa' | 'study-visa' | 'consultation';
    } | null;

    if (!state) {
        return <Navigate to="/" replace />;
    }

    if (isDemoPackageTitle(state.packageTitle)) {
        return (
            <div className="pt-32 pb-16 px-4">
                <div className="max-w-xl mx-auto bg-white rounded-2xl shadow-lg p-8 text-center border border-slate-100">
                    <span className="inline-block bg-slate-900 text-white px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider mb-4">DEMO, not for sale</span>
                    <h1 className="text-2xl font-bold text-slate-800 mb-3">This is a demo package</h1>
                    <p className="text-slate-600 mb-6">
                        Demo packages are examples to show the kind of trip we can plan. They cannot be booked or paid for.
                        Contact support and our team will prepare a real quote for your dates.
                    </p>
                    <Link to="/support" className="inline-block bg-[#F49129] text-white px-6 py-3 rounded-full font-semibold hover:bg-[#d67a1f] transition-colors">
                        Contact support for a quote
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="pt-20">
            <BookingForm
                packageId={state.packageId}
                packageTitle={state.packageTitle || 'Booking'}
                packagePrice={state.packagePrice || 0}
                packageImage={state.packageImage}
                packageLocation={state.packageLocation}
                bookingType={state.bookingType}
            />
        </div>
    );
};

export default Book;
