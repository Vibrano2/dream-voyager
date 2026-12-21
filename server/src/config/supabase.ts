import { createClient, SupabaseClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY;

if (!supabaseUrl || !anonKey) {
    console.error('CRITICAL: SUPABASE_URL and SUPABASE_ANON_KEY must be set.');
}
if (!serviceRoleKey) {
    console.warn('WARNING: SUPABASE_SERVICE_ROLE_KEY missing. Privileged database operations will fail under RLS.');
}

// Service-role client: bypasses RLS. Use ONLY for trusted server-side queries.
// Never call auth.signUp/signIn/signOut on it — that mutates its auth state
// and can leak one user's session into another request.
const supabase: SupabaseClient = createClient(
    supabaseUrl || 'https://placeholder.supabase.co',
    serviceRoleKey || anonKey || 'placeholder-key',
    { auth: { persistSession: false, autoRefreshToken: false } }
);

// Fresh anon client for auth operations (sign up / sign in). A new client per
// call keeps sessions isolated between requests.
export const createAuthClient = (): SupabaseClient => createClient(
    supabaseUrl || 'https://placeholder.supabase.co',
    anonKey || 'placeholder-key',
    { auth: { persistSession: false, autoRefreshToken: false } }
);

// Client that acts as the given user (RLS applies as that user).
export const createUserClient = (token: string): SupabaseClient => createClient(
    supabaseUrl || 'https://placeholder.supabase.co',
    anonKey || 'placeholder-key',
    {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${token}` } }
    }
);

export const supabaseConfigured = Boolean(supabaseUrl && anonKey);

export default supabase;
