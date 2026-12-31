import { useEffect, useState, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { effectiveConsent, hasGpcSignal, setConsent, CONSENT_EVENT, type ConsentChoice } from '../../lib/consent';
import { promoteAttribution, clearPersistedAttribution } from '../../lib/attribution';
import { initGoogleAnalytics, updateGoogleConsent, loadGoogleAdSense } from '../../lib/analytics';

// Consent gate for non-essential analytics and advertising.
// - Vercel Analytics / Speed Insights and Google AdSense load ONLY after
//   accept; on reject or a Global Privacy Control signal they never load.
// - GA (if VITE_GA_MEASUREMENT_ID is set) loads with Consent Mode defaults
//   denied and is updated from the banner choice.
// - GPC auto-rejects: no banner is shown and the choice is recorded.
const ConsentBanner = () => {
    const [choice, setChoice] = useState<ConsentChoice | null>(() => effectiveConsent());
    const [managing, setManaging] = useState(false);
    const [analyticsToggle, setAnalyticsToggle] = useState(false);
    const [Analytics, setAnalytics] = useState<ComponentType | null>(null);
    const [SpeedInsights, setSpeedInsights] = useState<ComponentType | null>(null);

    useEffect(() => {
        if (hasGpcSignal() && choice?.source !== 'gpc') {
            setChoice(setConsent(false, 'gpc'));
        }
        initGoogleAnalytics(effectiveConsent()?.analytics === true);
        const onChange = (e: Event) => setChoice((e as CustomEvent<ConsentChoice>).detail);
        window.addEventListener(CONSENT_EVENT, onChange);
        return () => window.removeEventListener(CONSENT_EVENT, onChange);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (choice?.analytics) {
            promoteAttribution();
            updateGoogleConsent(true);
            loadGoogleAdSense();
            let cancelled = false;
            import('@vercel/analytics/react').then((m) => {
                if (!cancelled) setAnalytics(() => m.Analytics as ComponentType);
            }).catch(() => { /* analytics unavailable: site works without it */ });
            import('@vercel/speed-insights/react').then((m) => {
                if (!cancelled) setSpeedInsights(() => m.SpeedInsights as ComponentType);
            }).catch(() => { /* as above */ });
            return () => { cancelled = true; };
        }
        if (choice && !choice.analytics) {
            clearPersistedAttribution();
            updateGoogleConsent(false);
        }
    }, [choice]);

    const decide = (analytics: boolean) => {
        setManaging(false);
        setChoice(setConsent(analytics));
    };

    return (
        <>
            {choice?.analytics && Analytics && <Analytics />}
            {choice?.analytics && SpeedInsights && <SpeedInsights />}
            {!choice && (
                <div
                    role="region"
                    aria-label="Cookie consent"
                    className="fixed bottom-0 inset-x-0 z-[60] bg-slate-900 text-white shadow-2xl"
                >
                    <div className="container mx-auto px-4 py-4 flex flex-col md:flex-row md:items-center gap-4">
                        <p className="text-sm text-slate-200 flex-1">
                            We use essential storage to run this site. With your permission we also use
                            analytics and advertising cookies (including Google AdSense) to understand how
                            the site is used and to show ads. See our{' '}
                            <Link to="/cookies" className="underline hover:text-brand-skyblue">Cookie Policy</Link>{' '}
                            and <Link to="/privacy" className="underline hover:text-brand-skyblue">Privacy Policy</Link>.
                        </p>
                        {managing ? (
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                <label className="flex items-center gap-2 text-sm min-h-[44px]">
                                    <input
                                        type="checkbox"
                                        checked={analyticsToggle}
                                        onChange={(e) => setAnalyticsToggle(e.target.checked)}
                                        className="w-5 h-5 accent-[#F49129]"
                                    />
                                    Analytics and advertising, including Google AdSense (non-essential)
                                </label>
                                <button
                                    type="button"
                                    onClick={() => decide(analyticsToggle)}
                                    className="min-h-[44px] px-5 rounded-full bg-brand-orange hover:bg-[#d67a1f] font-semibold text-sm"
                                >
                                    Save choice
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setManaging(false)}
                                    className="min-h-[44px] px-5 rounded-full border border-white/40 hover:bg-white/10 font-semibold text-sm"
                                >
                                    Back
                                </button>
                            </div>
                        ) : (
                            <div className="flex flex-wrap gap-3">
                                <button
                                    type="button"
                                    onClick={() => decide(true)}
                                    className="min-h-[44px] px-5 rounded-full bg-brand-orange hover:bg-[#d67a1f] font-semibold text-sm"
                                >
                                    Accept analytics and ads
                                </button>
                                <button
                                    type="button"
                                    onClick={() => decide(false)}
                                    className="min-h-[44px] px-5 rounded-full border border-white/40 hover:bg-white/10 font-semibold text-sm"
                                >
                                    Reject
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setManaging(true)}
                                    className="min-h-[44px] px-5 rounded-full border border-white/40 hover:bg-white/10 font-semibold text-sm"
                                >
                                    Manage
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </>
    );
};

export default ConsentBanner;
