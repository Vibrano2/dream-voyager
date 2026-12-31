import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Filter, Search } from 'lucide-react';
import CategorySection from '../components/home/CategorySection';
import { fetchPackages, PackageCardData } from '../services/packages';

// Categories match the packages table (see server/database/schema.sql).
const categories = [
    { id: 'all', name: 'All Packages' },
    { id: 'dubai', name: 'Dubai' },
    { id: 'europe', name: 'Europe' },
    { id: 'africa', name: 'Africa' },
    { id: 'asia', name: 'Asia' },
    { id: 'americas', name: 'Americas' },
    { id: 'honeymoon', name: 'Honeymoon' },
    { id: 'corporate', name: 'Corporate' },
    { id: 'study-visa', name: 'Study Visa' },
];

const Packages = () => {
    const [allPackages, setAllPackages] = useState<PackageCardData[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [searchParams] = useSearchParams();
    const locationParam = searchParams.get('location') || searchParams.get('search') || '';
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [searchTerm, setSearchTerm] = useState(locationParam);

    useEffect(() => {
        if (locationParam) setSearchTerm(locationParam);
    }, [locationParam]);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const packages = await fetchPackages();
                if (!cancelled) setAllPackages(packages);
            } catch (error) {
                console.error('Failed to load packages', error);
                if (!cancelled) setLoadError('We could not load packages right now. Please try again shortly, or contact support and tell us where you want to go.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, []);

    const filteredPackages = allPackages.filter(pkg => {
        const matchesCategory = selectedCategory === 'all' || pkg.category === selectedCategory;
        const matchesSearch = pkg.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
            pkg.location.toLowerCase().includes(searchTerm.toLowerCase());
        return matchesCategory && matchesSearch;
    });

    return (
        <div className="pt-32 pb-16 container mx-auto px-4 min-h-screen">
            <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-6">
                <div>
                    <h1 className="font-heading text-4xl font-bold mb-2">Our Travel Packages</h1>
                    <p className="text-slate-600">Find the perfect package for your next journey</p>
                </div>

                <div className="relative w-full min-w-0 md:w-80">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" size={20} />
                    <input
                        type="search"
                        aria-label="Search locations or packages"
                        placeholder="Search locations or packages..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 rounded-full border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#F49129] focus:border-transparent bg-white shadow-sm"
                    />
                </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap gap-2 mb-10 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2 mr-4 text-slate-400 font-medium">
                    <Filter size={18} /> Filters:
                </div>
                {categories.map(cat => (
                    <button
                        key={cat.id}
                        type="button"
                        aria-pressed={selectedCategory === cat.id}
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${selectedCategory === cat.id
                                ? 'bg-[#F49129] text-white shadow-md'
                                : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-100'
                            }`}
                    >
                        {cat.name}
                    </button>
                ))}
            </div>

            {loading ? (
                <div className="text-center py-20 bg-slate-50 rounded-2xl">
                    <p className="text-slate-500 text-lg">Loading packages...</p>
                </div>
            ) : loadError ? (
                <div className="text-center py-20 bg-slate-50 rounded-2xl">
                    <p className="text-slate-500 text-lg">{loadError}</p>
                </div>
            ) : filteredPackages.length > 0 ? (
                <CategorySection
                    title={selectedCategory === 'all' ? "All Packages" : `${categories.find(c => c.id === selectedCategory)?.name || ''} Packages`}
                    packages={filteredPackages}
                    showSeeAll={false}
                />
            ) : (
                <div className="text-center py-20 bg-slate-50 rounded-2xl">
                    <p className="text-slate-500 text-lg">
                        {allPackages.length === 0
                            ? 'No packages are available yet, contact support and tell us where you want to go.'
                            : 'No packages found matching your criteria.'}
                    </p>
                    <button
                        onClick={() => { setSelectedCategory('all'); setSearchTerm(''); }}
                        className="mt-4 text-[#F49129] font-medium hover:underline"
                    >
                        Clear filters
                    </button>
                </div>
            )}
        </div>
    );
};

export default Packages;
