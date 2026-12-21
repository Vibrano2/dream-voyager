import api from './api';

// A package as stored in the database / returned by GET /api/packages.
export interface ApiPackage {
    id: string;
    title: string;
    description?: string;
    location: string;
    duration: string;
    price: number;
    currency?: string;
    rating?: number;
    image_url?: string;
    category?: string;
    featured?: boolean;
    available?: boolean;
    inclusions?: string[];
    exclusions?: string[];
}

// Card shape used by CategorySection and friends.
export interface PackageCardData {
    id: string;
    title: string;
    location: string;
    duration: string;
    rating: number;
    image: string;
    price: string;
    priceNumeric: number;
    description: string;
    featured?: boolean;
    category?: string;
    inclusions?: string[];
}

export const formatNaira = (amount: number): string =>
    `₦${Number(amount || 0).toLocaleString('en-NG')}`;

export const toCardData = (pkg: ApiPackage): PackageCardData => ({
    id: pkg.id,
    title: pkg.title,
    location: pkg.location,
    duration: String(pkg.duration ?? ''),
    rating: Number(pkg.rating ?? 0),
    image: pkg.image_url || '',
    price: formatNaira(Number(pkg.price)),
    priceNumeric: Number(pkg.price),
    description: pkg.description || '',
    featured: pkg.featured,
    category: pkg.category,
    inclusions: pkg.inclusions || []
});

// Fetch real packages from the API. Throws on failure so callers can show an
// honest error/empty state instead of invented inventory.
export const fetchPackages = async (category?: string): Promise<PackageCardData[]> => {
    const response = await api.get('/packages', {
        params: category ? { category, limit: 100 } : { limit: 100 }
    });
    const packages: ApiPackage[] = response.data.packages || [];
    return packages.map(toCardData);
};
