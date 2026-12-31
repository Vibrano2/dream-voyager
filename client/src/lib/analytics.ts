// Google Analytics and Google AdSense seams, gated by the consent banner.
//
// GA is only active when VITE_GA_MEASUREMENT_ID is set at build time; unset
// means no GA request is made. When set, gtag loads with every consent type
// denied by default, then the banner choice updates analytics_storage
// (ad_storage / ad_user_data / ad_personalization stay denied for GA).
//
// AdSense is separate: its script is injected by loadGoogleAdSense(), which
// ConsentBanner calls only after the visitor accepts analytics and
// advertising cookies. Before that choice, or after a reject or a Global
// Privacy Control signal, no AdSense script is requested.

declare global {
    interface Window {
        dataLayer?: unknown[];
        gtag?: (...args: unknown[]) => void;
    }
}

const GA_ID = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined;
let initialised = false;

export const initGoogleAnalytics = (analyticsGranted: boolean): void => {
    if (!GA_ID || initialised) return;
    initialised = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = (...args: unknown[]) => {
        window.dataLayer?.push(args);
    };
    window.gtag('consent', 'default', {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'denied',
    });
    window.gtag('js', new Date());
    window.gtag('config', GA_ID);
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
    document.head.appendChild(script);
    if (analyticsGranted) updateGoogleConsent(true);
};

const ADSENSE_CLIENT = 'ca-pub-4568300793578913';
let adsenseLoaded = false;

/** Load Google AdSense. Call only after the visitor accepts advertising cookies. */
export const loadGoogleAdSense = (): void => {
    if (adsenseLoaded || document.getElementById('dv-adsense-script')) return;
    adsenseLoaded = true;
    const script = document.createElement('script');
    script.id = 'dv-adsense-script';
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
    document.head.appendChild(script);
};

export const updateGoogleConsent = (analyticsGranted: boolean): void => {
    if (!GA_ID || !window.gtag) return;
    window.gtag('consent', 'update', {
        analytics_storage: analyticsGranted ? 'granted' : 'denied',
    });
};
