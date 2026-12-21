import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import api from '../../../services/api';
import { supabase } from '../../../services/supabase';

// Types
interface User {
    id: string;
    email: string;
    full_name?: string;
    role?: 'admin' | 'customer' | 'agent';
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

    // Check if we have a nested profile object
    const profile = userData.profile || {};

    return {
        id: userData.id,
        email: userData.email,
        // Prefer top-level properties, fallback to profile properties
        phone: userData.phone || profile.phone,
        role: userData.role || profile.role,
        avatar_url: userData.avatar_url || profile.avatar_url,
        full_name: userData.full_name || profile.full_name || profile.fullName
    };
};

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



    // Load user profile on mount if token exists
    useEffect(() => {
        const loadUser = async () => {
            if (token) {
                try {
                    // Fetch user profile from backend
                    const response = await api.get('/auth/me');
                    setUser(normalizeUser(response.data.user));
                } catch (error) {
                    console.error('Failed to load user:', error);
                    // logout(); // Don't logout immediately, maybe token just expired or network error
                }
            }
            setLoading(false);
        };

        loadUser();

        // Listen for Supabase auth state changes (OAuth redirect, and
        // automatic token refresh — supabase-js rotates the access token
        // before expiry and we mirror the fresh one into local state).
        const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
            if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session) {
                // Sync with our local state and backend
                // Ideally backend verifies the token, but for now we trust the session
                // We might need to ensure a profile exists in our DB, which usually happens via trigger or manually
                // Since we don't have triggers, we might need a backend call to 'sync-profile'

                // However, for this MVP, we assume the token is good.
                // We can call /auth/me to verify and get extended profile

                localStorage.setItem('token', session.access_token);
                setToken(session.access_token);

                try {
                    const response = await api.get('/auth/me'); // This verifies the token with backend
                    setUser(normalizeUser(response.data.user));
                } catch (e) {
                    // Profile might not exist if user just signed up via OAuth
                }
            } else if (event === 'SIGNED_OUT') {
                logout();
            }
        });

        return () => subscription.unsubscribe();
    }, [token]);

    const login = useCallback((newToken: string, newUser: User, refreshToken?: string) => {
        localStorage.setItem('token', newToken);
        setToken(newToken);
        setUser(normalizeUser(newUser));
        // Hand the session to supabase-js so it auto-refreshes the access
        // token instead of the session silently dying at expiry.
        if (refreshToken) {
            supabase.auth.setSession({ access_token: newToken, refresh_token: refreshToken })
                .catch((error) => console.error('Failed to store session for refresh:', error));
        }
    }, []);

    const logout = useCallback(async () => {
        try {
            // Revoke the refresh token server-side, then clear local state.
            await api.post('/auth/logout');
        } catch {
            // Already-expired token etc. — local logout still proceeds.
        }
        try {
            await supabase.auth.signOut();
        } catch {
            // Ignore: local state is cleared below regardless.
        }
        localStorage.removeItem('token');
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
