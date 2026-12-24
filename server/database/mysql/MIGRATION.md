# Migrating Dream Voyager data: Supabase → cPanel MySQL

Owner-run steps. Nothing here has been executed against live data.
Order matters: **users first** (foreign keys), then packages, bookings,
payments, deliveries, blogs, settings, inquiries, newsletter.

## 0. Prepare

1. cPanel → MySQL Databases: create database + user, grant ALL on that DB.
2. cPanel → phpMyAdmin → select the DB → Import → `schema.sql` (this folder).
3. Decide the cutover window. Writes to Supabase after export will be lost,
   so export as late as possible / pause signups and bookings if needed.

## 1. Export from Supabase

Supabase Dashboard → SQL Editor. For each table, run the query and use
**Download CSV**. Password hashes live in `auth.users.encrypted_password`
(bcrypt `$2a$…` — directly compatible with this app's bcryptjs verifier,
so migrated users keep their passwords).

```sql
-- users (profile + password hash + verification state)
select p.id, p.email, u.encrypted_password as password_hash,
       p.full_name, p.phone, p.role, p.avatar_url,
       u.email_confirmed_at as email_verified_at,
       p.created_at, p.updated_at
from public.profiles p
join auth.users u on u.id = p.id;

-- Profiles with no auth user (should be none; check before cutover)
select p.* from public.profiles p
left join auth.users u on u.id = p.id where u.id is null;

-- Auth users with no profile (OAuth sign-ins that never got a profile;
-- they cannot log in until a profile row exists — decide per row)
select u.id, u.email, u.email_confirmed_at, u.created_at
from auth.users u
left join public.profiles p on p.id = u.id where p.id is null;

select * from public.packages;
select * from public.bookings;
select * from public.payments;
select * from public.deliveries;
select * from public.blogs;
select * from public.settings;
select * from public.inquiries;
select * from public.newsletter_subscribers;
```

Also audit admins before migrating (anyone could self-register as admin
before the 2026-12-21 fix):

```sql
select id, email, full_name, role, created_at
from public.profiles where role = 'admin';
```

## 2. Transform (CSV quirks)

- Booleans export as `true`/`false` → MySQL needs `1`/`0`
  (`available`, `featured`, `published`, settings flags).
- JSON columns (`inclusions`, `exclusions`, `passenger_details`,
  `metadata`, `details`, `universities`, `countries`) import as-is.
- `blogs.tags` is a Postgres array (`{a,b}`) → convert to JSON `["a","b"]`.
- Timestamps are ISO with `+00` → MySQL `DATETIME(3)` accepts
  `YYYY-MM-DD HH:MM:SS.fff`; strip the timezone suffix (values are UTC).
- Empty fields must import as NULL, not empty strings, for FK columns
  (`package_id`, `user_id`, `booking_id`).

## 3. Import into MySQL

phpMyAdmin → table → Import → CSV, in this order:
`profiles` → `packages` → `bookings` → `payments` → `deliveries` →
`blogs` → `settings` (update the seeded id=1 row instead of inserting) →
`inquiries` → `newsletter_subscribers`.

Or with the mysql client (adjust paths/columns per table):

```sql
LOAD DATA LOCAL INFILE 'profiles.csv' INTO TABLE profiles
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n' IGNORE 1 LINES
(id, email, password_hash, full_name, phone, role, avatar_url,
 email_verified_at, created_at, updated_at);
```

## 4. Verify before cutover

```sql
SELECT COUNT(*) FROM profiles;
SELECT email, role FROM profiles WHERE role = 'admin';
SELECT COUNT(*) FROM packages WHERE available = 1;
SELECT status, COUNT(*) FROM bookings GROUP BY status;
SELECT status, COUNT(*), SUM(amount) FROM payments GROUP BY status;
-- Orphan check (must be 0):
SELECT COUNT(*) FROM bookings b LEFT JOIN profiles p ON p.id = b.user_id
WHERE b.user_id IS NOT NULL AND p.id IS NULL;
```

Then on the preview deployment: log in with a migrated account (old
password), open My Bookings, Admin → Users/Bookings/Inquiries, and run a
Paystack **test** payment end to end.

## Notes

- Refresh tokens/sessions do not migrate: everyone logs in again once.
- OAuth-only users (Google/Facebook via Supabase, `password_hash` empty)
  must use "forgot password" to set a password; social login is disabled
  in the client until OAuth apps are set up directly.
- Keep the Supabase project read-only until the cPanel deployment has run
  clean for a while; it is your rollback.
