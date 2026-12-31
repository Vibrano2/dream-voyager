import { Link } from 'react-router-dom';

const Terms = () => {
    return (
        <div className="container mx-auto px-4 py-12">
            <h1 className="text-3xl font-heading font-bold mb-6">Terms of Service</h1>
            <div className="prose max-w-none text-gray-700">
                <p>Last updated: 31 December 2026</p>
                <p className="mt-4">
                    Please read these Terms of Service carefully before using the Dream Voyager website
                    and services. By using this website, creating an account or making a booking, you
                    agree to these terms.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">1. Who we are</h2>
                <p>
                    Dream Voyager is a travel agency based in Lagos, Nigeria. Contact us at{' '}
                    <a href="mailto:info@dreamvoyagerg.com" className="underline">info@dreamvoyagerg.com</a>{' '}
                    or <a href="tel:+2349011283505" className="underline">+234 9011 283 505</a>.
                    We help arrange travel services provided by third party suppliers such as airlines,
                    hotels and tour operators, and we provide visa and study application guidance.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">2. Demo packages and example options</h2>
                <p>
                    Packages marked DEMO are examples only and are not for sale. Flight and hotel options
                    marked as examples are for planning only and are not live inventory. For demo and
                    example options, our team confirms live availability, the supplier and the final
                    price for your dates before you pay.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">3. Bookings and payments</h2>
                <p>
                    All bookings are subject to supplier availability and confirmation. A booking is not
                    confirmed until we tell you it is confirmed and, where payment is required, your
                    payment has been received. Prices are confirmed before payment and may change until
                    a ticket or reservation is issued. Payments are processed through Paystack, and you
                    must pay the full amount shown for your booking unless we agree a deposit with you
                    in writing. Please check names, dates and passenger details carefully, as supplier
                    change fees may apply to corrections.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">4. Cancellations and refunds</h2>
                <p>
                    Cancellation and refund terms vary by supplier, fare and rate, and some bookings are
                    non-refundable. The terms that apply to your booking are explained before payment
                    where the supplier provides them. See our{' '}
                    <Link to="/refund" className="underline">Refund Policy</Link> for how to request a
                    cancellation or refund.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">5. Visa and study applications</h2>
                <p>
                    We provide guidance and document checks for visa and study applications. Admission
                    decisions are made by universities, and visa decisions are made by embassies,
                    consulates and immigration authorities. We cannot guarantee admission, a visa, or a
                    processing time, and a refusal does not by itself entitle you to a refund of fees
                    already paid to an embassy, university or other third party. Fees and processing
                    times shown on this website are indicative and are confirmed for your case before
                    payment. You are responsible for providing true, complete and up to date documents.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">6. Travel insurance</h2>
                <p>
                    Travel insurance quotes are provided by a partner insurer. Dream Voyager does not
                    underwrite insurance. Cover, limits, exclusions, excesses and claims are governed by
                    the insurer's policy wording, which you should read before buying.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">7. Your responsibilities</h2>
                <p>
                    You must provide accurate information, hold a valid passport and any visas or health
                    documents your trip requires, and arrive on time for flights and check-ins. Tell us
                    promptly if your contact details change so we can reach you about your booking.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">8. Liability</h2>
                <p>
                    We arrange services with reasonable care, but the travel services themselves are
                    provided by third party suppliers under their own terms. We are not responsible for
                    acts, omissions, delays, schedule changes or decisions of airlines, hotels, embassies,
                    universities, insurers or other suppliers that are outside our control. Nothing in
                    these terms limits liability that cannot be limited under applicable law.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">9. Privacy and cookies</h2>
                <p>
                    Our <Link to="/privacy" className="underline">Privacy Policy</Link> and{' '}
                    <Link to="/cookies" className="underline">Cookie Policy</Link> explain how we handle
                    personal information, analytics and advertising cookies.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">10. Governing law and changes</h2>
                <p>
                    These terms are governed by the laws of the Federal Republic of Nigeria. If we change
                    these terms, we will update the date at the top of this page, and the updated terms
                    will apply to bookings made after the change.
                </p>
            </div>
        </div>
    );
};

export default Terms;
