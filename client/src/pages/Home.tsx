import { useEffect, useState } from 'react';
import Hero from '../components/home/Hero';
import CategorySection from '../components/home/CategorySection';
import { fetchPackages, PackageCardData } from '../services/packages';

const Home = () => {
    const [dubaiSpecials, setDubaiSpecials] = useState<PackageCardData[]>([]);
    const [europeTours, setEuropeTours] = useState<PackageCardData[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const [dubai, europe] = await Promise.all([
                    fetchPackages('dubai', 4),
                    fetchPackages('europe', 4)
                ]);
                if (!cancelled) {
                    setDubaiSpecials(dubai.slice(0, 4));
                    setEuropeTours(europe.slice(0, 4));
                }
            } catch (error) {
                // No invented inventory: sections simply stay empty and the
                // Packages page explains how to reach us.
                console.error('Failed to load packages', error);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, []);

    return (
        <div className="min-h-screen pb-20">
            <Hero />
            {loading && (
                <div className="container mx-auto px-4 py-16 text-center text-slate-500">
                    Loading packages...
                </div>
            )}
            {!loading && dubaiSpecials.length > 0 && (
                <CategorySection
                    id="package-displays"
                    title="Dubai Specials"
                    packages={dubaiSpecials}
                    link="/packages"
                />
            )}
            {!loading && europeTours.length > 0 && (
                <div className="bg-slate-50">
                    <CategorySection
                        title="European Tours"
                        packages={europeTours}
                        link="/packages"
                    />
                </div>
            )}
            {!loading && dubaiSpecials.length === 0 && europeTours.length === 0 && (
                <div id="package-displays" className="container mx-auto px-4 py-16 text-center">
                    <h2 className="font-heading text-3xl font-bold mb-3">Packages coming soon</h2>
                    <p className="text-slate-600">
                        Our team is preparing new trips. Tell us where you want to go via{' '}
                        <a href="/support" className="text-[#F49129] font-medium hover:underline">support</a>{' '}
                        and we will put together options for you.
                    </p>
                </div>
            )}
        </div>
    );
};

export default Home;
