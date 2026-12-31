import { Link } from 'react-router-dom';

const Privacy = () => {
    return (
        <div className="container mx-auto px-4 py-12">
            <h1 className="text-3xl font-heading font-bold mb-6">Privacy Policy</h1>
            <div className="prose max-w-none text-gray-700">
                <p>Last updated: 31 December 2026</p>
                <p className="mt-4">
                    This Privacy Policy explains how Dream Voyager collects, uses, shares and protects
                    personal information when you use dreamvoyagerg.com, create an account, make a
                    booking or enquiry, or contact us.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">1. Who is responsible for your data</h2>
                <p>
                    Dream Voyager is the data controller for personal information collected through this
                    website. You can contact us about privacy at{' '}
                    <a href="mailto:info@dreamvoyagerg.com" className="underline">info@dreamvoyagerg.com</a>{' '}
                    or by phone on <a href="tel:+2349011283505" className="underline">+234 9011 283 505</a>.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">2. Information we collect</h2>
                <ul className="list-disc pl-6 space-y-2">
                    <li><strong>Account information:</strong> your name, email address, phone number and password (stored in hashed form by our authentication system).</li>
                    <li><strong>Booking and passenger information:</strong> travel dates, destinations, passenger names and ages, passport numbers where you choose to provide them or where a supplier or embassy requires them, special requests, and contact details for the booking.</li>
                    <li><strong>Enquiry and chat information:</strong> messages you send through our forms or chat widget, including visa, study, corporate, insurance and support enquiries, and newsletter sign-ups.</li>
                    <li><strong>Payment references:</strong> booking references, amounts, payment status and transaction references from our payment provider. Card payments are processed by Paystack, and we do not store your full card details.</li>
                    <li><strong>Technical and usage information:</strong> pages visited, device and browser information, consent choices, and campaign attribution such as utm parameters from a link you arrived through, as described in our <Link to="/cookies" className="underline">Cookie Policy</Link>.</li>
                </ul>

                <h2 className="text-xl font-bold mt-6 mb-3">3. How we use your information</h2>
                <p>
                    We use your information to create and manage your account, prepare quotes, make and
                    manage bookings, help with visa and study applications, request insurance quotes,
                    take payment, communicate with you about an enquiry or booking, prevent fraud and
                    abuse, keep records we are legally required to keep, and improve our services.
                    If you give us a phone number, we use it to contact you about that enquiry or
                    booking. We only contact you by phone or WhatsApp about offers if you tick the
                    separate optional consent box on a form. Newsletter emails include an unsubscribe link.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">4. Who we share information with</h2>
                <p>
                    We share only the information needed for the purpose, with providers and suppliers
                    such as: Paystack for payment processing; Google for analytics and, only after you
                    accept advertising cookies, Google AdSense advertising; Cloudflare for security
                    checks such as Turnstile and for content delivery; our email (SMTP) provider for
                    sending account, booking and enquiry emails; and travel suppliers and authorities
                    relevant to your request, such as airlines, hotels, tour suppliers, embassies and
                    consulates, universities, and a partner insurer for an insurance quote. We do not
                    sell your personal information.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">5. Cookies, analytics and advertising</h2>
                <p>
                    Essential storage keeps the site working, for example staying signed in and
                    remembering your consent choice. Non-essential analytics and advertising cookies,
                    including Google AdSense, only load after you accept them in the consent banner.
                    If you reject, or your browser sends a Global Privacy Control signal, they do not
                    load. Campaign attribution is kept only for your current session unless you accept,
                    in which case the first visit attribution is remembered so we can tell which
                    campaigns lead to enquiries. It is attached only to enquiries, newsletter sign-ups
                    and bookings you submit yourself. See our{' '}
                    <Link to="/cookies" className="underline">Cookie Policy</Link> for the full table,
                    and use the Cookie settings button in the footer to change your choice.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">6. How long we keep information</h2>
                <p>
                    We keep account and booking records while your account is active and for as long as
                    needed to complete your travel, handle refunds or disputes, and meet tax, accounting
                    and other legal obligations. Enquiry and chat messages are kept while we deal with
                    your request and for a reasonable period afterwards so we can follow up. Passport
                    and passenger details are kept only for the booking or application they were provided
                    for and any legal record keeping that applies. When information is no longer needed,
                    we delete or anonymise it.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">7. Your rights</h2>
                <p>
                    Subject to applicable law, including the Nigeria Data Protection Act, you may ask us
                    to access the personal information we hold about you, export a copy of it, correct
                    it, delete it, restrict or object to certain uses, and withdraw consent where we rely
                    on consent. To make a request, email{' '}
                    <a href="mailto:info@dreamvoyagerg.com" className="underline">info@dreamvoyagerg.com</a>{' '}
                    from the email address linked to your account where possible. We may need to verify
                    your identity, and some records may need to be kept where the law requires it, for
                    example payment and tax records. If you are unhappy with our response, you may
                    complain to the Nigeria Data Protection Commission.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">8. Children</h2>
                <p>
                    Our website and accounts are intended for adults. A parent or guardian may provide a
                    child passenger's details as part of a family booking. Please do not create an
                    account for a child or send us a child's information except as part of a booking you
                    are making for them.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">9. International transfers</h2>
                <p>
                    Some providers and suppliers, such as payment, analytics, advertising, security and
                    email providers, airlines, hotels, embassies and universities, may process information
                    outside Nigeria. Where that happens, we share only what is needed for your booking,
                    application or the service you asked for.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">10. Security and changes</h2>
                <p>
                    We use reasonable technical and organisational measures to protect your information,
                    but no online service can be completely secure. Please keep your password private.
                    If we change this policy, we will update the date at the top of this page.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">11. Contact us</h2>
                <p>
                    Questions about this Privacy Policy: email{' '}
                    <a href="mailto:info@dreamvoyagerg.com" className="underline">info@dreamvoyagerg.com</a>{' '}
                    or call <a href="tel:+2349011283505" className="underline">+234 9011 283 505</a>.
                </p>
            </div>
        </div>
    );
};

export default Privacy;
