import { useEffect, useState } from 'react';
import { Mail, Phone, MapPin, Send } from 'lucide-react';
import { submitInquiry } from '../services/inquiries';
import Turnstile from '../components/common/Turnstile';


// Honest FAQ: only facts already true in the product. The FAQPage JSON-LD
// below is generated from this same array so schema matches visible text.
const FAQS = [
    {
        question: 'How does booking confirmation work?',
        answer: 'For a listed package, you submit your booking details and are redirected to payment. For a custom flight, hotel or package request, our team reviews and confirms the final price first, and payment opens after that confirmation — you can follow the request in My Bookings.',
    },
    {
        question: 'When do I pay for a custom travel request?',
        answer: 'After our team confirms your request and its final price. Payment is not taken for a custom request before that confirmation.',
    },
    {
        question: 'What if no packages are listed?',
        answer: 'Package availability is shown live on the packages page. If no packages are available yet, contact support and tell us where you want to go, and we will help you plan the trip.',
    },
    {
        question: 'How do I contact Dream Voyager?',
        answer: 'Email info@dreamvoyagerg.com, call +2349011DREAM VOY, or send a message using the form on this page.',
    },
    {
        question: 'How do I unsubscribe from the newsletter?',
        answer: 'Use the unsubscribe link in any newsletter email and you will be removed from the mailing list.',
    },
];

const Support = () => {
    const [formData, setFormData] = useState({ name: '', email: '', subject: 'General Inquiry', message: '' });
    const [submitting, setSubmitting] = useState(false);
    const [status, setStatus] = useState<'idle' | 'sent' | 'error'>('idle');
    const [errorMessage, setErrorMessage] = useState('');
    const [turnstileToken, setTurnstileToken] = useState('');

    useEffect(() => {
        const script = document.createElement('script');
        script.type = 'application/ld+json';
        script.dataset.faq = 'support';
        script.textContent = JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: FAQS.map((f) => ({
                '@type': 'Question',
                name: f.question,
                acceptedAnswer: { '@type': 'Answer', text: f.answer },
            })),
        });
        document.head.appendChild(script);
        return () => { script.remove(); };
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setStatus('idle');
        try {
            await submitInquiry({
                type: 'support',
                name: formData.name,
                email: formData.email,
                subject: formData.subject,
                message: formData.message,
                ...(turnstileToken ? { turnstile_token: turnstileToken } : {})
            });
            setStatus('sent');
            setFormData({ name: '', email: '', subject: 'General Inquiry', message: '' });
        } catch (error: any) {
            setStatus('error');
            setErrorMessage(error.response?.data?.error || 'Something went wrong. Please try again, or email us directly.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="container mx-auto px-4 py-12">
            <h1 className="text-3xl font-heading font-bold mb-8 text-center">Contact Support</h1>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-12 max-w-6xl mx-auto">
                {/* Contact Info */}
                <div className="bg-white p-8 rounded-2xl shadow-lg border border-gray-100">
                    <h2 className="text-2xl font-bold mb-6 text-gray-800">Get in Touch</h2>
                    <p className="text-gray-600 mb-8">
                        Have a question about your booking or need help planning your trip? Send us a message, email or call and our team will assist you.
                    </p>

                    <div className="space-y-6">
                        <div className="flex items-start gap-4">
                            <div className="w-12 h-12 rounded-full bg-brand-skyblue/10 flex items-center justify-center flex-shrink-0">
                                <Phone className="text-brand-skyblue" size={24} />
                            </div>
                            <div>
                                <h3 className="font-bold text-gray-800">Phone</h3>
                                <p className="text-gray-600 mb-1">Call us about your booking or trip.</p>
                                <a href="tel:+2349011283505" className="text-brand-orange font-medium hover:underline">+2349011DREAM VOY</a>
                            </div>
                        </div>

                        <div className="flex items-start gap-4">
                            <div className="w-12 h-12 rounded-full bg-brand-skyblue/10 flex items-center justify-center flex-shrink-0">
                                <Mail className="text-brand-skyblue" size={24} />
                            </div>
                            <div>
                                <h3 className="font-bold text-gray-800">Email</h3>
                                <p className="text-gray-600 mb-1">Our friendly team is here to help.</p>
                                <a href="mailto:info@dreamvoyagerg.com" className="text-brand-orange font-medium hover:underline">info@dreamvoyagerg.com</a>
                            </div>
                        </div>

                        <div className="flex items-start gap-4">
                            <div className="w-12 h-12 rounded-full bg-brand-skyblue/10 flex items-center justify-center flex-shrink-0">
                                <MapPin className="text-brand-skyblue" size={24} />
                            </div>
                            <div>
                                <h3 className="font-bold text-gray-800">Office</h3>
                                <p className="text-gray-600 mb-1">Come say hello at our office HQ.</p>
                                <p className="text-gray-800 font-medium">Osota Masque, Ikorodu Lagos</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Contact Form */}
                <div className="bg-white p-8 rounded-2xl shadow-lg border border-gray-100">
                    <h2 className="text-2xl font-bold mb-6 text-gray-800">Send us a Message</h2>
                    <form className="space-y-4" onSubmit={handleSubmit}>
                        <div>
                            <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
                            <input
                                type="text"
                                id="name"
                                required
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-brand-skyblue focus:border-brand-skyblue dark:border-gray-600"
                                placeholder="Your name"
                            />
                        </div>
                        <div>
                            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                            <input
                                type="email"
                                id="email"
                                required
                                value={formData.email}
                                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-brand-skyblue focus:border-brand-skyblue dark:border-gray-600"
                                placeholder="you@example.com"
                            />
                        </div>
                        <div>
                            <label htmlFor="subject" className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
                            <select
                                id="subject"
                                value={formData.subject}
                                onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                                className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-brand-skyblue focus:border-brand-skyblue dark:border-gray-600"
                            >
                                <option>General Inquiry</option>
                                <option>Booking Issue</option>
                                <option>Feedback</option>
                                <option>Other</option>
                            </select>
                        </div>
                        <div>
                            <label htmlFor="message" className="block text-sm font-medium text-gray-700 mb-1">Message</label>
                            <textarea
                                id="message"
                                required
                                value={formData.message}
                                onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                                rows={4}
                                className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-brand-skyblue focus:border-brand-skyblue dark:border-gray-600"
                                placeholder="How can we help you?"
                            ></textarea>
                        </div>
                        {status === 'sent' && (
                            <p role="status" className="text-green-600 text-sm font-medium">Message sent — our team will get back to you shortly.</p>
                        )}
                        {status === 'error' && (
                            <p role="alert" className="text-red-600 text-sm">{errorMessage}</p>
                        )}
                        <Turnstile onToken={setTurnstileToken} />
                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full min-h-[44px] bg-brand-orange hover:bg-orange-600 text-white font-bold py-3 px-6 rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                        >
                            {submitting ? 'Sending...' : 'Send Message'} <Send size={18} />
                        </button>
                    </form>
                </div>
            </div>

            {/* FAQ — visible text matches the FAQPage JSON-LD exactly */}
            <section aria-labelledby="support-faq-heading" className="max-w-4xl mx-auto mt-16">
                <h2 id="support-faq-heading" className="text-2xl font-heading font-bold mb-6 text-center">Frequently Asked Questions</h2>
                <div className="space-y-4">
                    {FAQS.map((f) => (
                        <div key={f.question} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                            <h3 className="font-bold text-gray-800 mb-2">{f.question}</h3>
                            <p className="text-gray-600">{f.answer}</p>
                        </div>
                    ))}
                </div>
            </section>
        </div>
    );
};

export default Support;
