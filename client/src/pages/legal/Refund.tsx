import { Link } from 'react-router-dom';

const Refund = () => {
    return (
        <div className="container mx-auto px-4 py-12">
            <h1 className="text-3xl font-heading font-bold mb-6">Refund Policy</h1>
            <div className="prose max-w-none text-gray-700">
                <p>Last updated: 31 December 2026</p>
                <p className="mt-4">
                    This Refund Policy explains how cancellations and refunds work for bookings made
                    with Dream Voyager. It should be read with our{' '}
                    <Link to="/terms" className="underline">Terms of Service</Link>.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">1. Supplier terms decide most refunds</h2>
                <p>
                    Cancellation and refund terms vary by supplier, fare and rate. Airlines, hotels, tour
                    suppliers, embassies, universities and insurers each set their own terms, and some
                    bookings, fares and fees are non-refundable. The terms that apply to your booking
                    are explained before payment where the supplier provides them. If a supplier does
                    not refund us, we cannot refund that part of your payment.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">2. How to request a cancellation or refund</h2>
                <p>
                    Email <a href="mailto:info@dreamvoyagerg.com" className="underline">info@dreamvoyagerg.com</a>{' '}
                    or call <a href="tel:+2349011283505" className="underline">+234 9011 283 505</a> with
                    your booking reference and the reason for the request, as early as possible. Earlier
                    requests usually have more options under supplier terms. We will check the supplier
                    terms for your booking and tell you what refund, credit or change is available
                    before we cancel anything, where the supplier allows us to check first.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">3. Visa, study and insurance fees</h2>
                <p>
                    Embassy, consulate, university and insurer fees are set by those organisations and
                    are often non-refundable once an application or policy has been submitted or issued,
                    including where a visa or admission application is refused. Our guidance does not
                    guarantee approval. Any refund of third party fees depends on that organisation's
                    own policy.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">4. Demo packages and example options</h2>
                <p>
                    Packages marked DEMO are not for sale and example flight and hotel options are not
                    live inventory, so no payment should be made for them. If you believe you were
                    charged for a demo package or an example option, contact us straight away with your
                    booking reference so we can investigate.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">5. How approved refunds are paid</h2>
                <p>
                    Where a refund is approved, it is paid back through the original payment method
                    where possible, for example through Paystack to the card or account you paid with.
                    The amount refunded is the amount the supplier refunds, less any supplier or payment
                    charges that apply under the booking terms. Timing depends on the supplier and your
                    bank or card provider, so we will tell you when we have submitted the refund and
                    give you the reference we receive.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">6. Supplier cancellations and changes</h2>
                <p>
                    If a supplier cancels or changes your flight, hotel or tour, the options available,
                    such as rebooking, credit or refund, are set by that supplier's terms and any rights
                    you have under applicable law. Contact us as soon as you learn of a change and we
                    will help you deal with the supplier.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">7. Contact us first</h2>
                <p>
                    If something has gone wrong with a payment or booking, please contact us first at{' '}
                    <a href="mailto:info@dreamvoyagerg.com" className="underline">info@dreamvoyagerg.com</a>{' '}
                    so we can check the booking and help resolve it.
                </p>
            </div>
        </div>
    );
};

export default Refund;
