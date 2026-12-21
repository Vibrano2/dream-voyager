import { Request, Response } from 'express';
import supabase, { createAuthClient, createUserClient } from '../config/supabase.js';
import { isEmail, cleanString } from '../utils/validate.js';

// Roles are NEVER taken from the client or from user_metadata (both are
// user-controlled). New accounts are always 'customer'; admins are promoted
// out of band (SQL / setAdmin script) by someone with service-role access.
const DEFAULT_ROLE = 'customer';

// @desc    Register a new user
export const signup = async (req: Request, res: Response) => {
    const { email, password, fullName, phone } = req.body ?? {};

    if (!isEmail(email) || !password || !cleanString(fullName, 120)) {
        return res.status(400).json({ error: 'Please provide a valid email, password, and full name' });
    }
    if (phone !== undefined && cleanString(phone, 30, false) === null) {
        return res.status(400).json({ error: 'Invalid phone number' });
    }
    if (typeof password !== 'string' || password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    try {
        // 1. Create user in Supabase Auth (isolated anon client, not service role)
        const { data: authData, error: authError } = await createAuthClient().auth.signUp({
            email,
            password,
            options: {
                data: {
                    full_name: fullName,
                    phone: phone
                }
            }
        });

        if (authError) {
            return res.status(400).json({ error: authError.message });
        }

        if (!authData.user) {
            return res.status(400).json({ error: 'User creation failed' });
        }

        // 2. Create profile in public.profiles table, always as customer.
        //    Upsert-ignore so a retried signup does not fail on the PK.
        const { error: profileError } = await supabase
            .from('profiles')
            .upsert(
                [{
                    id: authData.user.id,
                    email: email,
                    full_name: fullName,
                    phone: phone,
                    role: DEFAULT_ROLE
                }],
                { onConflict: 'id', ignoreDuplicates: true }
            );

        if (profileError) {
            console.error('Profile creation failed:', profileError);
            return res.status(500).json({ error: 'User created but profile setup failed' });
        }

        res.status(201).json({
            message: 'User registered successfully',
            user: {
                id: authData.user.id,
                email: authData.user.email,
                role: DEFAULT_ROLE,
                full_name: fullName
            },
            session: authData.session
        });

    } catch (error: any) {
        console.error('Signup error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// Fetch the caller's profile, creating a customer profile if missing
// (e.g. first OAuth sign-in). Never derives role from user_metadata.
const ensureProfile = async (token: string, user: any) => {
    const userClient = createUserClient(token);

    const { data: profile } = await userClient
        .from('profiles')
        .select('role, full_name, avatar_url, phone, email')
        .eq('id', user.id)
        .single();

    if (profile) return profile;

    const { data: newProfile, error: createError } = await userClient
        .from('profiles')
        .insert({
            id: user.id,
            email: user.email,
            full_name: user.user_metadata?.full_name || user.email?.split('@')[0],
            role: DEFAULT_ROLE
        })
        .select('role, full_name, avatar_url, phone, email')
        .single();

    if (createError) {
        console.error('Failed to auto-create profile:', createError);
        return null;
    }
    return newProfile;
};

// @desc    Authenticate user & get token
export const login = async (req: Request, res: Response) => {
    const { email, password } = req.body ?? {};

    if (!isEmail(email) || typeof password !== 'string' || !password || password.length > 200) {
        return res.status(400).json({ error: 'Please provide email and password' });
    }

    try {
        const { data, error } = await createAuthClient().auth.signInWithPassword({
            email,
            password
        });

        if (error || !data.session) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        const profile = await ensureProfile(data.session.access_token, data.user);
        const effectiveRole = profile?.role || DEFAULT_ROLE;

        res.json({
            message: 'Login successful',
            user: {
                id: data.user.id,
                email: data.user.email,
                role: effectiveRole,
                full_name: profile?.full_name || data.user.user_metadata?.full_name,
                avatar_url: profile?.avatar_url
            },
            session: data.session
        });

    } catch (error: any) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Logout user (revokes the caller's refresh token server-side)
export const logout = async (req: Request, res: Response) => {
    try {
        const token = req.headers.authorization?.startsWith('Bearer ')
            ? req.headers.authorization.slice('Bearer '.length)
            : undefined;
        if (token) {
            await createUserClient(token).auth.signOut();
        }
        res.json({ message: 'Logged out successfully' });
    } catch (error) {
        res.status(500).json({ error: 'Logout failed' });
    }
};

// @desc    Get current user profile
export const getProfile = async (req: Request, res: Response) => {
    try {
        const user = req.user;
        const token = req.headers.authorization?.slice('Bearer '.length) || '';

        const profile = await ensureProfile(token, user);
        if (!profile) {
            return res.status(404).json({ error: 'Profile not found' });
        }

        res.json({
            user: {
                ...profile,
                id: user.id,
                email: user.email
            }
        });
    } catch (error) {
        console.error('Get profile error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};
