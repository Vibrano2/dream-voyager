import { Link } from 'react-router-dom';

const rows = [
    {
        name: 'token, refresh_token',
        provider: 'Dream Voyager',
        purpose: 'Auth localStorage that keeps you signed in and refreshes your session.',
        type: 'Essential',
        duration: 'Until you log out or the session expires',
    },
    {
        name: 'dv-consent-v1',
        provider: 'Dream Voyager',
        purpose: 'Remembers your analytics and advertising cookie choice.',
        type: 'Essential',
        duration: 'Until you change your choice or clear site storage',
    },
    {
        name: 'dv-attribution-session',
        provider: 'Dream Voyager',
        purpose: 'Session storage for campaign attribution, such as utm parameters, attached only to enquiries and bookings you submit.',
        type: 'Essential for the session',
        duration: 'Current browser session',
    },
    {
        name: 'dv-attribution-first-touch',
        provider: 'Dream Voyager',
        purpose: 'Remembers first visit campaign attribution after you accept analytics and advertising cookies.',
        type: 'Non-essential, after consent',
        duration: 'Until you reject, send a Global Privacy Control signal, or clear site storage',
    },
    {
        name: 'Google Analytics cookies',
        provider: 'Google',
        purpose: 'Analytics to understand how the site is used, only where analytics is configured and you accept.',
        type: 'Non-essential, after consent',
        duration: 'Set by Google, see Google cookie information',
    },
    {
        name: 'Google AdSense and advertising cookies',
        provider: 'Google',
        purpose: 'Advertising cookies used by Google AdSense to show and measure ads. The AdSense script only loads after you accept analytics and advertising cookies.',
        type: 'Non-essential, after consent',
        duration: 'Set by Google, see Google cookie information',
    },
    {
        name: 'Vercel Analytics and Speed Insights',
        provider: 'Vercel',
        purpose: 'Site usage and performance measurement, loaded only after you accept.',
        type: 'Non-essential, after consent',
        duration: 'Set by Vercel',
    },
    {
        name: 'Cloudflare Turnstile',
        provider: 'Cloudflare',
        purpose: 'Security check that helps tell people from bots on forms, where Turnstile is configured.',
        type: 'Essential security',
        duration: 'Set by Cloudflare for the security check',
    },
];

const Cookies = () => {
    return (
        <div className="container mx-auto px-4 py-12">
            <h1 className="text-3xl font-heading font-bold mb-6">Cookie Policy</h1>
            <div className="prose max-w-none text-gray-700">
                <p>Last updated: 31 December 2026</p>
                <p className="mt-4">
                    This Cookie Policy explains how Dream Voyager uses cookies and similar storage,
                    including localStorage and sessionStorage, when you visit dreamvoyagerg.com.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">1. What cookies and storage are</h2>
                <p>
                    Cookies are small data files placed on your device. LocalStorage and sessionStorage
                    are browser storage that work in a similar way. We refer to all of them as cookies
                    and storage in this policy.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">2. Essential and non-essential storage</h2>
                <p>
                    Essential storage keeps the site working, for example staying signed in, remembering
                    your consent choice and running form security checks. Non-essential analytics and
                    advertising cookies, including Google Analytics where configured, Google AdSense
                    advertising cookies, and Vercel Analytics and Speed Insights, only load after you
                    accept them in the consent banner. If you reject, or your browser sends a Global
                    Privacy Control signal, they do not load.
                </p>

                <h2 className="text-xl font-bold mt-6 mb-3">3. Cookies and storage we use</h2>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm border border-gray-200">
                        <thead>
                            <tr className="bg-gray-50 text-left">
                                <th className="border border-gray-200 px-3 py-2">Name</th>
                                <th className="border border-gray-200 px-3 py-2">Provider</th>
                                <th className="border border-gray-200 px-3 py-2">Purpose</th>
                                <th className="border border-gray-200 px-3 py-2">Type</th>
                                <th className="border border-gray-200 px-3 py-2">Duration</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <tr key={row.name}>
                                    <td className="border border-gray-200 px-3 py-2 font-medium">{row.name}</td>
                                    <td className="border border-gray-200 px-3 py-2">{row.provider}</td>
                                    <td className="border border-gray-200 px-3 py-2">{row.purpose}</td>
                                    <td className="border border-gray-200 px-3 py-2">{row.type}</td>
                                    <td className="border border-gray-200 px-3 py-2">{row.duration}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <h2 className="text-xl font-bold mt-6 mb-3">4. Changing your choice</h2>
                <p>
                    Use the Cookie settings button in the footer to reopen the consent banner and change
                    your choice. You can also clear this site's storage in your browser, which brings
                    the banner back. Rejecting non-essential cookies does not stop you using the site,
                    booking, or contacting us. See our{' '}
                    <Link to="/privacy" className="underline">Privacy Policy</Link> for how we handle
                    personal information.
                </p>
            </div>
        </div>
    );
};

export default Cookies;
