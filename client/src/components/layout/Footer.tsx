import { useState } from 'react';
import { Mail, Phone, MapPin } from 'lucide-react';

// Brand icons (lucide-react 1.x removed brand glyphs)
const FacebookIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.5 21v-7h2.4l.4-3h-2.8V9.1c0-.9.3-1.5 1.6-1.5h1.3V4.9c-.3 0-1.1-.1-2-.1-2 0-3.4 1.2-3.4 3.5V11H8.5v3H11v7h2.5z"/></svg>
);
const InstagramIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="0.6" fill="currentColor"/></svg>
);
const TwitterIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.7 3H21l-7.3 8.3L22.2 21h-6.7l-5.2-6.3L4.4 21H1l7.8-8.9L1.8 3h6.9l4.7 5.7L17.7 3zm-1.2 16h1.9L7.1 4.9H5.1L16.5 19z"/></svg>
);
const LinkedinIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3zM9 9h3.8v1.7h.1c.5-1 1.8-2 3.7-2 4 0 4.7 2.6 4.7 6V21h-4v-5.5c0-1.3 0-3-1.9-3s-2.2 1.4-2.2 2.9V21H9z"/></svg>
);
import { Link } from 'react-router-dom';
import { subscribeNewsletter } from '../../services/inquiries';
import Turnstile from '../common/Turnstile';

const Footer = () => {
    const [newsletterEmail, setNewsletterEmail] = useState('');
    const [newsletterStatus, setNewsletterStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
    const [turnstileToken, setTurnstileToken] = useState('');

    const reopenCookieSettings = () => {
        try {
            localStorage.removeItem('dv-consent-v1');
        } catch {
            /* storage unavailable: reload still reopens the banner where possible */
        }
        window.location.reload();
    };

    const handleSubscribe = async (e: React.FormEvent) => {
        e.preventDefault();
        setNewsletterStatus('sending');
        try {
            await subscribeNewsletter(newsletterEmail, turnstileToken ? { turnstile_token: turnstileToken } : {});
            setNewsletterStatus('done');
            setNewsletterEmail('');
        } catch {
            setNewsletterStatus('error');
        }
    };
    return (
        <footer className="bg-black text-white">
            {/* Main Footer */}
            <div className="container mx-auto px-4 py-12">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                    {/* Company Info */}
                    <div>
                        <img
                            src="/logo-small.webp"
                            alt="Dream Voyager"
                            width={1024}
                            height={682}
                            loading="lazy"
                            decoding="async"
                            className="h-12 w-auto mb-4"
                        />
                        <p className="text-gray-300 text-sm mb-4">
                            Your trusted partner for unforgettable travel experiences.
                            Explore the world with confidence and style.
                        </p>
                        <div className="flex gap-3">
                            <a href="https://www.facebook.com/share/1CvQ3Lg7W8/?mibextid=wwXIfr" target="_blank" rel="noopener noreferrer" aria-label="Dream Voyager on Facebook"
                                className="w-11 h-11 rounded-full bg-white/10 hover:bg-brand-skyblue flex items-center justify-center transition-colors">
                                <FacebookIcon />
                            </a>
                            <a href="https://www.instagram.com/dreamvoyagerg?igsh=OXZlNW9xcHd3OGJ4&utm_source=qr" target="_blank" rel="noopener noreferrer" aria-label="Dream Voyager on Instagram"
                                className="w-11 h-11 rounded-full bg-white/10 hover:bg-brand-orange flex items-center justify-center transition-colors">
                                <InstagramIcon />
                            </a>
                            <a href="https://twitter.com/dreamvoyager" target="_blank" rel="noopener noreferrer" aria-label="Dream Voyager on X (Twitter)"
                                className="w-11 h-11 rounded-full bg-white/10 hover:bg-brand-skyblue flex items-center justify-center transition-colors">
                                <TwitterIcon />
                            </a>
                            <a href="https://linkedin.com/company/dreamvoyager" target="_blank" rel="noopener noreferrer" aria-label="Dream Voyager on LinkedIn"
                                className="w-11 h-11 rounded-full bg-white/10 hover:bg-brand-skyblue flex items-center justify-center transition-colors">
                                <LinkedinIcon />
                            </a>
                        </div>
                    </div>

                    {/* Quick Links */}
                    <div>
                        <h3 className="font-heading font-bold text-lg mb-4">Quick Links</h3>
                        <ul className="space-y-2">
                            <li>
                                <Link to="/about" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    About Us
                                </Link>
                            </li>
                            <li>
                                <Link to="/packages" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    Travel Packages
                                </Link>
                            </li>
                            <li>
                                <Link to="/destinations" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    Destinations
                                </Link>
                            </li>
                            <li>
                                <Link to="/visa" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    Visa Assistance
                                </Link>
                            </li>
                            <li>
                                <Link to="/study-visa" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    Study Visa Assist
                                </Link>
                            </li>
                            <li>
                                <Link to="/hotels" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    Hotels
                                </Link>
                            </li>
                            <li>
                                <Link to="/services" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    All Services
                                </Link>
                            </li>
                            <li>
                                <a href="https://blog.dreamvoyagerg.com" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    Travel Blog
                                </a>
                            </li>
                        </ul>
                    </div>

                    {/* Services */}
                    <div>
                        <h3 className="font-heading font-bold text-lg mb-4">Our Services</h3>
                        <ul className="space-y-2">
                            <li>
                                <Link to="/flights" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    Flight Bookings
                                </Link>
                            </li>
                            <li>
                                <Link to="/honeymoon" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    Honeymoon Packages
                                </Link>
                            </li>
                            <li>
                                <Link to="/corporate" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    Corporate Travel
                                </Link>
                            </li>

                            <li>
                                <Link to="/insurance" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    Travel Insurance
                                </Link>
                            </li>
                            <li>
                                <Link to="/support" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    Support
                                </Link>
                            </li>
                        </ul>
                    </div>

                    {/* Contact Info */}
                    <div>
                        <h3 className="font-heading font-bold text-lg mb-4">Contact Us</h3>
                        <ul className="space-y-3">
                            <li className="flex items-start gap-3">
                                <MapPin size={18} className="text-brand-skyblue mt-0.5 flex-shrink-0" />
                                <span className="text-gray-300 text-sm">
                                    Osota Masque, Ikorodu Lagos
                                </span>
                            </li>
                            <li className="flex items-center gap-3">
                                <Phone size={18} className="text-brand-skyblue flex-shrink-0" />
                                <a href="tel:+2349011283505" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    +234 9011 283 505
                                </a>
                            </li>
                            <li className="flex items-center gap-3">
                                <Mail size={18} className="text-brand-skyblue flex-shrink-0" />
                                <a href="mailto:info@dreamvoyagerg.com" className="text-gray-300 hover:text-brand-skyblue transition-colors text-sm">
                                    info@dreamvoyagerg.com
                                </a>
                            </li>
                        </ul>

                        {/* Newsletter */}
                        <div className="mt-6">
                            <h4 className="font-medium mb-2 text-sm">Subscribe to Newsletter</h4>
                            <form className="flex gap-2 min-w-0" onSubmit={handleSubscribe}>
                                <label htmlFor="newsletter-email" className="sr-only">Email address for newsletter</label>
                                <input
                                    id="newsletter-email"
                                    type="email"
                                    required
                                    value={newsletterEmail}
                                    onChange={(e) => setNewsletterEmail(e.target.value)}
                                    placeholder="Your email"
                                    className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder-gray-400 text-sm focus:outline-none focus:border-brand-skyblue"
                                />
                                <button
                                    type="submit"
                                    disabled={newsletterStatus === 'sending'}
                                    className="min-h-[44px] px-4 py-2 bg-brand-orange hover:bg-[#d67a1f] rounded-lg font-medium text-sm transition-colors disabled:opacity-60"
                                >
                                    {newsletterStatus === 'sending' ? '...' : 'Subscribe'}
                                </button>
                            </form>
                            <Turnstile onToken={setTurnstileToken} />
                            {newsletterStatus === 'done' && (
                                <p role="status" className="text-green-400 text-xs mt-2">Subscribed, welcome aboard!</p>
                            )}
                            {newsletterStatus === 'error' && (
                                <p role="alert" className="text-red-400 text-xs mt-2">Could not subscribe. Please check your email and try again.</p>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Bottom Bar */}
            <div className="border-t border-white/10">
                <div className="container mx-auto px-4 py-6">
                    <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                        <p className="text-gray-400 text-sm">
                            © {new Date().getFullYear()} Dream Voyager. All rights reserved. <span className="opacity-50 ml-2 text-xs">v1.1 (Prod)</span>
                        </p>
                        <div className="flex flex-wrap justify-center gap-6">
                            <Link to="/privacy" className="text-gray-400 hover:text-brand-skyblue transition-colors text-sm">
                                Privacy Policy
                            </Link>
                            <Link to="/terms" className="text-gray-400 hover:text-brand-skyblue transition-colors text-sm">
                                Terms of Service
                            </Link>
                            <Link to="/cookies" className="text-gray-400 hover:text-brand-skyblue transition-colors text-sm">
                                Cookie Policy
                            </Link>
                            <Link to="/refund" className="text-gray-400 hover:text-brand-skyblue transition-colors text-sm">
                                Refund Policy
                            </Link>
                            <button
                                type="button"
                                onClick={reopenCookieSettings}
                                className="text-gray-400 hover:text-brand-skyblue transition-colors text-sm"
                            >
                                Cookie settings
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </footer>
    );
};

export default Footer;
