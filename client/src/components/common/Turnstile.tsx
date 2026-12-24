import { useEffect, useRef } from 'react';

// Cloudflare Turnstile seam: renders only when VITE_TURNSTILE_SITE_KEY is
// set at build time. Unset = no widget, no third-party script, forms submit
// without a token (server treats the token as optional in that mode).
// No new dependency: the official script is loaded once, explicitly rendered.

declare global {
    interface Window {
        turnstile?: {
            render: (el: HTMLElement, opts: Record<string, unknown>) => string;
            remove: (id: string) => void;
        };
    }
}

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
let scriptPromise: Promise<void> | null = null;

const loadScript = (): Promise<void> => {
    if (window.turnstile) return Promise.resolve();
    if (!scriptPromise) {
        scriptPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
            script.async = true;
            script.onload = () => resolve();
            script.onerror = () => reject(new Error('Turnstile script failed to load'));
            document.head.appendChild(script);
        });
    }
    return scriptPromise;
};

interface TurnstileProps {
    onToken: (token: string) => void;
}

const Turnstile = ({ onToken }: TurnstileProps) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const tokenRef = useRef(onToken);
    tokenRef.current = onToken;

    useEffect(() => {
        if (!SITE_KEY || !containerRef.current) return;
        let widgetId: string | undefined;
        let cancelled = false;
        loadScript()
            .then(() => {
                if (cancelled || !containerRef.current || !window.turnstile) return;
                widgetId = window.turnstile.render(containerRef.current, {
                    sitekey: SITE_KEY,
                    callback: (token: string) => tokenRef.current(token),
                    'expired-callback': () => tokenRef.current(''),
                    'error-callback': () => tokenRef.current(''),
                });
            })
            .catch(() => { /* widget unavailable: form still submits, server decides */ });
        return () => {
            cancelled = true;
            if (widgetId && window.turnstile) {
                try { window.turnstile.remove(widgetId); } catch { /* already gone */ }
            }
        };
    }, []);

    if (!SITE_KEY) return null;
    return <div ref={containerRef} className="my-2" aria-label="Bot protection check" />;
};

export default Turnstile;
