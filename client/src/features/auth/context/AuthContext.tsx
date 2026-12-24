import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useRef } from 'react';
import api from '../../../services/api';

// Types
interface User {
    id: string;
    email: string;
    full_name?: string;
    role?: 'admin' | 'customer' | 'agent';
    scopes?: string[];
    phone?: string;
    avatar_url?: string;
}

interface AuthContextType {
    user: User | null;
    token: string | null;
    loading: boolean;
    login: (token: string, user: User, refreshToken?: string) => void;
    logout: () => Promise<void>;
    updateUser: (user: User) => void;
    isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Helper to handle inconsistent backend responses (nested profile vs flat)
const normalizeUser = (userData: any): User | null => {
    if (!userData) return null;
    const profile = userData.profile || {};
    return {
        id: userData.id,
        email: userData.email,
        phone: userData.phone || profile.phone,
        role: userData.role || profile.role,
        avatar_url: userData.avatar_url || profile.avatar_url,
        full_name: userData.full_name || profile.full_name || profile.fullName,
        scopes: Array.isArray(userData.scopes) ? userData.scopes
            : Array.isArray(profile.scopes) ? profile.scopes : []
    };
};

// NOTE: tokens live in localStorage (unchanged from the Supabase era).
// Moving to httpOnly cookies is a separate, deliberate change.
export const AuthProvider = ({ children }: { children: ReactNode }) => {
    const [user, setUser] = useState<User | null>(null);
    const [token, setToken] = useState<string | null>(() => {
        try {
            return localStorage.getItem('token');
        } catch (error) {
            console.error('Failed to access localStorage:', error);
            return null;
        }
    });
    const [loading, setLoading] = useState(true);
    const loadedForToken = useRef<string | null>(null);

    // Restore the session on mount / token change. The api interceptor
    // transparently rotates the refresh token if the access token expired.
    useEffect(() => {
        if (!token) {
            setLoading(false);
            return;
        }
        if (loadedForToken.current === token) return;
        loadedForToken.current = token;

        (async () => {
            try {
                const response = await api.get('/auth/me');
                setUser(normalizeUser(response.data.user));
                // Interceptor may have rotated tokens during that call.
                const fresh = localStorage.getItem('token');
                if (fresh && fresh !== token) setToken(fresh);
            } catch (error: any) {
                // Only a definitive 401 ends the session; network/5xx
                // failures keep the stored token for the next attempt.
                if (error?.response?.status === 401) {
                    localStorage.removeItem('token');
                    localStorage.removeItem('refresh_token');
                    setToken(null);
                    setUser(null);
                } else {
                    console.error('Failed to load user:', error);
                }
            }
            setLoading(false);
        })();
    }, [token]);

    const login = useCallback((newToken: string, newUser: User, refreshToken?: string) => {
        localStorage.setItem('token', newToken);
        if (refreshToken) localStorage.setItem('refresh_token', refreshToken);
        loadedForToken.current = newToken;
        setToken(newToken);
        setUser(normalizeUser(newUser));
    }, []);

    const logout = useCallback(async () => {
        try {
            // Revoke the refresh-token family server-side.
            await api.post('/auth/logout', {
                refresh_token: localStorage.getItem('refresh_token') || undefined,
            });
        } catch {
            // Already-expired token etc. — local logout still proceeds.
        }
        localStorage.removeItem('token');
        localStorage.removeItem('refresh_token');
        loadedForToken.current = null;
        setToken(null);
        setUser(null);
    }, []);

    const updateUser = useCallback((updatedUser: User) => {
        setUser(normalizeUser(updatedUser));
    }, []);

    const value = {
        user,
        token,
        loading,
        login,
        logout,
        updateUser,
        isAuthenticated: !!user
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};

// Custom hook to use auth context
export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

// Admin scope check for rendering only — the server enforces scopes
// on every request regardless of what the UI shows. 'super' = all.
export const hasAdminScope = (user: User | null, ...required: string[]): boolean =>
    !!user && user.role === 'admin' &&
    (user.scopes?.includes('super') || required.some((scope) => user.scopes?.includes(scope)));
