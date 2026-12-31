import { useState } from 'react';
import { submitInquiry } from '../services/inquiries';
import PhoneConsent from '../components/common/PhoneConsent';
import Turnstile from '../components/common/Turnstile';
import { Shield, CheckCircle2, AlertCircle, ArrowRight, Phone, FileText, Umbrella } from 'lucide-react';

const Insurance = () => {
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        phone: '',
        destination: '',
        travelDate: '',
        duration: '',
        travelers: '1'
    });

    const [phoneMarketingConsent, setPhoneMarketingConsent] = useState(false);
    const [turnstileToken, setTurnstileToken] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setSubmitError('');
        try {
            await submitInquiry({
                type: 'insurance',
                name: formData.name,
                email: formData.email,
                phone: formData.phone,
                subject: `Travel insurance quote, ${formData.destination}`,
                message: `Insurance quote request for ${formData.travelers} traveler(s) to ${formData.destination}.`,
                details: {
                    destination: formData.destination,
                    travelDate: formData.travelDate,
                    durationDays: formData.duration,
                    travelers: formData.travelers
                },
                phone_marketing_consent: phoneMarketingConsent,
                ...(turnstileToken ? { turnstile_token: turnstileToken } : {})
            });
            alert('Your insurance quote request has been received. One of our agents will contact you shortly.');
            setFormData({
                name: '',
                email: '',
                phone: '',
                destination: '',
                travelDate: '',
                duration: '',
                travelers: '1'
            });
        } catch (error: any) {
            console.error('Error submitting form:', error);
            setSubmitError(error.response?.data?.error || 'Something went wrong. Please try again, or call us directly.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen pt-24 pb-16">
            {/* Hero */}
            <div className="relative bg-gradient-to-br from-indigo-900 to-blue-900 text-white py-20 overflow-hidden">
                <div className="absolute inset-0 opacity-10">
                    <img loading="lazy" decoding="async"
                        src="https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&q=80&w=1920"
                        alt="Insurance"
                        className="w-full h-full object-cover"
                    />
                </div>
                <div className="container mx-auto px-4 relative z-10 text-center">
                    <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md px-4 py-2 rounded-full mb-4 border border-white/20">
                        <Shield size={20} className="text-indigo-300" />
                        <span className="font-semibold">Travel Protection</span>
                    </div>
                    <h1 className="font-heading text-4xl md:text-6xl font-bold mb-4">Travel with Confidence</h1>
                    <p className="text-lg text-indigo-100 max-w-2xl mx-auto">
                        Ask us for a travel insurance quote. Cover is provided by a partner insurer, and the policy terms, limits and exclusions apply.
                    </p>
                </div>
            </div>

            <div className="container mx-auto px-4 -mt-10 relative z-10">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16">
                    {[
                        { icon: Umbrella, title: "Medical Cover Options", desc: "Some policies may cover emergency medical expenses and evacuation. Check the quote terms." },
                        { icon: AlertCircle, title: "Trip Cancellation Options", desc: "Some policies may reimburse certain non-refundable costs. Terms and exclusions apply." },
                        { icon: FileText, title: "Baggage Cover Options", desc: "Some policies may cover lost, stolen or damaged luggage up to policy limits." }
                    ].map((item, idx) => (
                        <div key={idx} className="bg-white p-6 rounded-2xl shadow-xl text-center border border-slate-100">
                            <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center mx-auto mb-4">
                                <item.icon size={24} />
                            </div>
                            <h3 className="font-bold text-lg mb-2">{item.title}</h3>
                            <p className="text-slate-600 text-sm">{item.desc}</p>
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
                    {/* Info Section */}
                    <div>
                        <h2 className="font-heading text-3xl font-bold mb-6">Why Do You Need Travel Insurance?</h2>
                        <div className="space-y-6">
                            {[
                                "Possible cover for unexpected illness or injury abroad, subject to policy terms",
                                "Possible cover for flight cancellations or severe delays, subject to policy terms",
                                "Possible cover for lost or stolen travel documents, subject to policy terms",
                                "Possible legal liability cover, subject to policy terms",
                                "Emergency assistance may be included in some policies, check your quote"
                            ].map((item, i) => (
                                <div key={i} className="flex items-center gap-3">
                                    <CheckCircle2 size={20} className="text-green-500 flex-shrink-0" />
                                    <span className="text-slate-700 font-medium">{item}</span>
                                </div>
                            ))}
                        </div>

                        <p className="mt-8 text-sm text-slate-600">
                            Dream Voyager does not underwrite insurance. Any quote is provided by a partner insurer,
                            and cover, limits, exclusions, excesses and claims are governed by that insurer's policy
                            wording. Please read the policy before you buy.
                        </p>

                        <div className="mt-8 bg-indigo-50 p-6 rounded-2xl border border-indigo-100">
                            <h4 className="font-bold text-indigo-900 mb-2 flex items-center gap-2">
                                <Phone size={18} /> Questions About a Quote?
                            </h4>
                            <p className="text-indigo-700 text-sm mb-4">
                                Contact our team about a quote. Claims are handled by the insurer under the policy terms.
                            </p>
                            <a href="tel:+2349011283505" className="text-indigo-600 font-bold hover:underline">
                                Call +234 9011 283 505
                            </a>
                        </div>
                    </div>

                    {/* Form Section */}
                    <div className="bg-white rounded-3xl shadow-lg border border-slate-100 overflow-hidden">
                        <div className="bg-slate-900 text-white p-6">
                            <h3 className="font-heading text-xl font-bold">Request a Quote</h3>
                            <p className="text-slate-400 text-sm">Fill in your details and we will request a quote from a partner insurer. Policy terms apply.</p>
                        </div>
                        <form onSubmit={handleSubmit} className="p-6 space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold mb-1 text-slate-700">Full Name</label>
                                    <input
                                        type="text" required
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        placeholder="John Doe"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold mb-1 text-slate-700">Email Address</label>
                                    <input
                                        type="email" required
                                        value={formData.email}
                                        onChange={e => setFormData({ ...formData, email: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        placeholder="john@example.com"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold mb-1 text-slate-700">Phone Number</label>
                                    <input
                                        type="tel" required
                                        value={formData.phone}
                                        onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        placeholder="+234..."
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold mb-1 text-slate-700">Destination</label>
                                    <input
                                        type="text" required
                                        value={formData.destination}
                                        onChange={e => setFormData({ ...formData, destination: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        placeholder="Europe, USA, etc."
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold mb-1 text-slate-700">Travel Date</label>
                                    <input
                                        type="date" required
                                        value={formData.travelDate}
                                        onChange={e => setFormData({ ...formData, travelDate: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold mb-1 text-slate-700">Duration (Days)</label>
                                    <input
                                        type="number" required min="1"
                                        value={formData.duration}
                                        onChange={e => setFormData({ ...formData, duration: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                        placeholder="7"
                                    />
                                </div>
                            </div>

                            <PhoneConsent id="insurance-phone-consent" checked={phoneMarketingConsent} onChange={setPhoneMarketingConsent} />
                            <Turnstile onToken={setTurnstileToken} />
                            {submitError && <p role="alert" className="text-red-600 text-sm">{submitError}</p>}
                            <button type="submit" disabled={submitting} className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-60">
                                {submitting ? 'Submitting...' : 'Request Quote'} <ArrowRight size={18} />
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Insurance;
