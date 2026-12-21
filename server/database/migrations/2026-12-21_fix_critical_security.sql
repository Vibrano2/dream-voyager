-- Dream Voyager critical security fixes (2026-12-21)
-- Run this once in the Supabase SQL editor against the EXISTING database.
-- Idempotent: safe to re-run. Fresh installs get the same state from schema.sql.
--
-- Fixes:
--  1. Users could UPDATE their own profiles.role to 'admin' via PostgREST.
--  2. Users could INSERT bookings directly with status='PAID', total 0.
--  3. Recursive RLS policies on profiles (policy querying its own table).
--  4. Paystack/Resend secret keys stored in settings (dropped; rotate them
--     if real values were ever entered in the admin Settings page).
--  5. Missing bookings.booking_type, blogs and settings tables.

-- ---------------------------------------------------------------------------
-- Admin check without RLS recursion (SECURITY DEFINER bypasses RLS internally)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin'
    );
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, anon;

-- ---------------------------------------------------------------------------
-- Profiles: users may edit only harmless columns of their own row.
-- Column grants are the enforcement: role/email/id are not updatable by
-- authenticated/anon at all, whatever the RLS policy says.
-- ---------------------------------------------------------------------------
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own profile" ON profiles;
CREATE POLICY "Users can view their own profile"
    ON profiles FOR SELECT
    USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can create their own customer profile" ON profiles;
CREATE POLICY "Users can create their own customer profile"
    ON profiles FOR INSERT
    WITH CHECK (auth.uid() = id AND role = 'customer');

DROP POLICY IF EXISTS "Users can update their own profile" ON profiles;
CREATE POLICY "Users can update their own profile"
    ON profiles FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can view all profiles" ON profiles;
CREATE POLICY "Admins can view all profiles"
    ON profiles FOR SELECT
    USING (public.is_admin());

REVOKE UPDATE ON profiles FROM authenticated, anon;
GRANT UPDATE (full_name, phone, avatar_url) ON profiles TO authenticated;

-- ---------------------------------------------------------------------------
-- Packages / bookings / payments / deliveries: replace recursive admin
-- policies with is_admin(), and remove direct client booking inserts.
-- Bookings are created only by the API (service role), which prices them.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Admins can manage packages" ON packages;
CREATE POLICY "Admins can manage packages"
    ON packages FOR ALL
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Users can create their own bookings" ON bookings;
REVOKE INSERT, UPDATE, DELETE ON bookings FROM authenticated, anon;

DROP POLICY IF EXISTS "Admins can view all bookings" ON bookings;
CREATE POLICY "Admins can view all bookings"
    ON bookings FOR SELECT
    USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can update all bookings" ON bookings;
CREATE POLICY "Admins can update all bookings"
    ON bookings FOR UPDATE
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can view all payments" ON payments;
CREATE POLICY "Admins can view all payments"
    ON payments FOR SELECT
    USING (public.is_admin());

REVOKE INSERT, UPDATE, DELETE ON payments FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON deliveries FROM authenticated, anon;

-- ---------------------------------------------------------------------------
-- Schema drift: columns/tables the code requires
-- ---------------------------------------------------------------------------
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS booking_type TEXT NOT NULL DEFAULT 'package';

CREATE TABLE IF NOT EXISTS blogs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title TEXT NOT NULL,
    content TEXT,
    author TEXT,
    image_url TEXT,
    tags TEXT[] DEFAULT '{}',
    published BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE blogs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can view published blogs" ON blogs;
CREATE POLICY "Anyone can view published blogs"
    ON blogs FOR SELECT
    USING (published = TRUE);
DROP POLICY IF EXISTS "Admins can manage blogs" ON blogs;
CREATE POLICY "Admins can manage blogs"
    ON blogs FOR ALL
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Settings: NO secret columns. Paystack secret / Resend keys live in env only.
CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    site_name TEXT DEFAULT 'Dream Voyager',
    site_email TEXT,
    support_email TEXT,
    currency TEXT DEFAULT 'NGN',
    paystack_public_key TEXT,
    maintenance_mode BOOLEAN DEFAULT FALSE,
    allow_registration BOOLEAN DEFAULT TRUE,
    require_email_verification BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
INSERT INTO settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
-- No policies: only the service-role API can read/write settings.
REVOKE ALL ON settings FROM authenticated, anon;

-- Drop previously stored secrets if the columns exist.
-- ROTATE the Paystack secret key and Resend API key if real values were
-- ever saved through the admin Settings page: they were readable by any
-- (self-registered) admin account.
ALTER TABLE settings DROP COLUMN IF EXISTS paystack_secret_key;
ALTER TABLE settings DROP COLUMN IF EXISTS resend_api_key;
