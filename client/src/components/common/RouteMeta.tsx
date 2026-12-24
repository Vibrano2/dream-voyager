import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

// Per-route title + canonical + description for the main public pages.
// Private routes (admin/account/payment/auth) get a generic title and no
// canonical claim beyond the site root default in index.html.

const SITE = 'https://dreamvoyagerg.com';
const DEFAULT_TITLE = 'Dream Voyager - Premium Travel Experiences';
const DEFAULT_DESCRIPTION =
    'Dream Voyager helps you plan travel packages, flights, hotels, visa and study-visa assistance, honeymoon and corporate travel, and travel insurance. Contact info@dreamvoyagerg.com.';

const ROUTES: Record<string, { title: string; description: string }> = {
    '/': { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION },
    '/destinations': { title: 'Destinations | Dream Voyager', description: 'Explore destinations with Dream Voyager and tell us where you want to go.' },
    '/packages': { title: 'Travel Packages | Dream Voyager', description: 'Browse current Dream Voyager travel packages. Availability is shown live; contact support if no packages are listed.' },
    '/services': { title: 'Services | Dream Voyager', description: 'Dream Voyager services: packages, flights, hotels, visa assistance, honeymoon, corporate travel and travel insurance.' },
    '/flights': { title: 'Flights | Dream Voyager', description: 'Request a flight booking with Dream Voyager. Custom requests are confirmed by our team before payment opens.' },
    '/hotels': { title: 'Hotels | Dream Voyager', description: 'Request a hotel booking with Dream Voyager. Custom requests are confirmed by our team before payment opens.' },
    '/visa': { title: 'Visa Assistance | Dream Voyager', description: 'Visa assistance from Dream Voyager. Contact info@dreamvoyagerg.com to discuss your trip.' },
    '/study-visa': { title: 'Study Visa Assistance | Dream Voyager', description: 'Study-visa assistance from Dream Voyager for students planning to study abroad.' },
    '/honeymoon': { title: 'Honeymoon Travel | Dream Voyager', description: 'Plan a honeymoon trip with Dream Voyager.' },
    '/corporate': { title: 'Corporate Travel | Dream Voyager', description: 'Corporate and group travel enquiries with Dream Voyager.' },
    '/insurance': { title: 'Travel Insurance | Dream Voyager', description: 'Request a travel insurance quote from Dream Voyager.' },
    '/about': { title: 'About | Dream Voyager', description: 'About Dream Voyager, a travel agency helping you plan packages, flights, hotels and visa assistance.' },
    '/blog': { title: 'Travel Blog | Dream Voyager', description: 'Travel tips, destination guides and stories from Dream Voyager.' },
    '/support': { title: 'Support / Contact | Dream Voyager', description: 'Contact Dream Voyager support at info@dreamvoyagerg.com or +2349011DREAM VOY, or send a message.' },
    '/privacy': { title: 'Privacy Policy | Dream Voyager', description: 'How Dream Voyager collects, uses and protects your personal information.' },
    '/terms': { title: 'Terms of Service | Dream Voyager', description: 'Dream Voyager terms of service.' },
    '/cookies': { title: 'Cookie Policy | Dream Voyager', description: 'How Dream Voyager uses cookies and similar technologies, and how consent and Global Privacy Control are honoured.' },
};

const RouteMeta = () => {
    const { pathname } = useLocation();

    useEffect(() => {
        const isBlogPost = pathname.startsWith('/blog/');
        const meta = ROUTES[pathname];
        document.title = meta?.title ?? (isBlogPost ? 'Travel Blog | Dream Voyager' : DEFAULT_TITLE);

        let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
        if (!canonical) {
            canonical = document.createElement('link');
            canonical.rel = 'canonical';
            document.head.appendChild(canonical);
        }
        canonical.href = meta || isBlogPost ? `${SITE}${pathname === '/' ? '/' : pathname}` : `${SITE}/`;

        const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
        if (description) description.content = meta?.description ?? DEFAULT_DESCRIPTION;
    }, [pathname]);

    return null;
};

export default RouteMeta;
