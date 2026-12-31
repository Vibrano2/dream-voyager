import { ChevronRight, ArrowRight, Plane, Briefcase, Map, Heart, Globe, Sparkles, MessageCircle } from 'lucide-react';
import { Link } from 'react-router-dom';

const categories = [
    { name: 'Flight Bookings', icon: Plane, path: '/flights' },
    { name: 'Visa Assistance', icon: Map, path: '/visa' },
    { name: 'Honeymoon Trips', icon: Heart, path: '/honeymoon' },
    { name: 'Corporate Travel', icon: Briefcase, path: '/corporate' },
    { name: 'Study Visa Assist', icon: Globe, path: '/study-visa' },
];

// Honest hero: brand messaging only. No hardcoded prices, deals, ratings or
// destination offers, real packages come from the API (see Home) and
// anything else starts as a conversation with the team via /support.
const Hero = () => {
    return (
        <section className="relative min-h-[600px] flex items-center pt-32 pb-16 overflow-hidden">
            <div className="absolute inset-0 z-0">
                <div className="absolute inset-0 bg-black/40 z-10" /> {/* Overlay for readability */}
                <img
                    src="/hero-cinematic.webp"
                    alt="Dream Voyager travel"
                    fetchPriority="high"
                    decoding="async"
                    className="w-full h-full object-cover"
                />
            </div>

            <div className="container mx-auto px-4 relative z-10">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

                    {/* Left Column: Categories */}
                    <div className="lg:col-span-3">
                        <div className="flex flex-col bg-white/10 backdrop-blur-md rounded-2xl shadow-2xl border border-white/20 overflow-hidden">
                            <div className="p-5 bg-slate-900/80 text-white backdrop-blur-sm border-b border-white/10">
                                <h3 className="font-heading font-semibold text-lg flex items-center gap-2">
                                    <Sparkles size={20} className="text-[#F49129]" />
                                    Categories
                                </h3>
                            </div>
                            <div className="flex-1 overflow-y-auto py-3 max-h-[400px]">
                                {categories.map((cat, idx) => (
                                    <Link
                                        key={idx}
                                        to={cat.path}
                                        className="flex items-center justify-between px-5 py-4 hover:bg-white/20 group text-white transition-all duration-200 border-l-4 border-transparent hover:border-[#F49129]"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center group-hover:bg-[#F49129] transition-colors duration-200">
                                                <cat.icon size={20} className="text-white" />
                                            </div>
                                            <span className="font-semibold text-sm">{cat.name}</span>
                                        </div>
                                        <ChevronRight size={16} className="opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all duration-200 text-[#F49129]" />
                                    </Link>
                                ))}
                                <Link to="/services" className="flex items-center gap-2 px-5 py-4 text-sm text-[#F49129] font-semibold hover:gap-3 transition-all duration-200 mt-2 hover:bg-white/10">
                                    View All Services <ArrowRight size={16} />
                                </Link>
                            </div>
                        </div>
                    </div>

                    {/* Center: Brand message */}
                    <div className="col-span-1 lg:col-span-6 flex flex-col justify-center min-h-[400px]">
                        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20 shadow-2xl text-white mt-12">
                            <span className="inline-block bg-[#F49129] text-white font-semibold tracking-wide mb-3 px-3 py-1 rounded-full text-sm shadow-lg">
                                Dream Voyager
                            </span>
                            <h2 className="font-heading text-3xl md:text-4xl lg:text-5xl font-bold mb-4 leading-tight drop-shadow-lg">
                                Experience the Magic of Travel
                            </h2>
                            <p className="text-white/90 text-base md:text-lg mb-6">
                                Tell us where you want to go and our team will put together
                                real options for you, flights, stays, visas and full trips,
                                confirmed before you pay.
                            </p>
                            <div className="flex flex-wrap items-center gap-4">
                                <Link to="/packages" className="btn-accent flex items-center gap-2 group/btn px-6 py-3 text-base shadow-lg hover:shadow-[#F49129]/50">
                                    Browse Packages
                                    <ArrowRight size={18} className="group-hover/btn:translate-x-1 transition-transform" />
                                </Link>
                                <Link to="/support" className="flex items-center gap-2 px-6 py-3 text-base font-semibold rounded-full bg-white/15 border border-white/30 hover:bg-white/25 transition-colors">
                                    <MessageCircle size={18} />
                                    Talk to Our Team
                                </Link>
                            </div>
                        </div>
                    </div>

                    {/* Right Column: Plan with us */}
                    <div className="lg:col-span-3 flex flex-col gap-5">
                        <div className="bg-slate-900/80 backdrop-blur-md rounded-2xl p-5 text-white shadow-xl border border-white/20">
                            <div className="flex items-center gap-2">
                                <Sparkles size={20} className="text-[#F49129]" />
                                <span className="font-heading font-semibold text-lg">Plan With Us</span>
                            </div>
                        </div>
                        <Link
                            to="/support"
                            className="bg-white/10 backdrop-blur-md p-5 rounded-2xl shadow-xl border border-white/20 flex flex-col justify-center hover:bg-white/20 hover:-translate-y-1 transition-all duration-300 group"
                        >
                            <h3 className="font-heading font-bold text-white text-lg mb-2 group-hover:text-[#F49129] transition-colors">
                                Have a trip in mind?
                            </h3>
                            <p className="text-white/85 text-sm mb-3">
                                Share your destination and dates, we confirm live
                                availability and the final price before any payment.
                            </p>
                            <span className="text-sm text-[#F49129] font-semibold flex items-center gap-2 group-hover:gap-3 transition-all">
                                Start a Request <ArrowRight size={16} />
                            </span>
                        </Link>
                        <Link
                            to="/packages"
                            className="bg-white/10 backdrop-blur-md p-5 rounded-2xl shadow-xl border border-white/20 flex flex-col justify-center hover:bg-white/20 hover:-translate-y-1 transition-all duration-300 group"
                        >
                            <h3 className="font-heading font-bold text-white text-lg mb-2 group-hover:text-[#F49129] transition-colors">
                                See current packages
                            </h3>
                            <p className="text-white/85 text-sm mb-3">
                                Packages listed here are the ones our team has published
                                with confirmed details.
                            </p>
                            <span className="text-sm text-[#F49129] font-semibold flex items-center gap-2 group-hover:gap-3 transition-all">
                                View Packages <ArrowRight size={16} />
                            </span>
                        </Link>
                    </div>

                </div>
            </div>
        </section>
    );
};

export default Hero;
