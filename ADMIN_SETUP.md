# Admin Dashboard Setup Guide

Dream Voyager runs on cPanel: React client in `public_html`, Express API
as a cPanel Node.js (Passenger) app at same-origin `/api`, MySQL database,
own auth (bcrypt + JWT). No Supabase.

## 🔐 Creating an Admin User

Roles live in the `profiles.role` column and are never taken from the
client. New signups are always `customer`.

1. Sign up normally on the site with the admin email.
2. Promote the account in phpMyAdmin (or Admin → Users once one admin exists):

```sql
UPDATE profiles SET role = 'admin' WHERE email = 'you@dreamvoyagerg.com';
```

3. Log in at `https://dreamvoyagerg.com/admin/login`.

## 🛡️ Multi-Admin Scoped Roles

One person can hold several scopes. `profiles.role = 'admin'` is the
coarse gate; rows in `admin_scopes` decide what that admin may do.
Scopes are checked server-side on every request (loaded from the DB,
never from the JWT), so revocation is instant. The admin UI only
shows sections the signed-in admin's scopes allow.

| Scope | Grants |
|---|---|
| `super` | Everything, incl. allocating/revoking other admins |
| `support` | Inquiries inbox (Admin → Inquiries) |
| `catalogue` | Packages + blogs, incl. hidden/unpublished |
| `bookings` | View/manage all bookings + deliveries |
| `finance` | Revenue on the dashboard |
| `users` | User list + profile edits (cannot create/demote admins) |
| `settings` | Site settings |
| `analytics` | Dashboard stats, read-only (revenue hidden) |

**Allocating:** Admin → Admins (super only) → enter the teammate's
email + tick scopes → Allocate. They must sign up first with that
email; there is no invite email. Edit scopes or Revoke (demotes to
customer) from the same page. Guards: you cannot revoke yourself or
remove the last super admin. Every allocation change is written to
`audit_log`.

**First super admin:** sign up, then promote via SQL (above) — an
admin with no `admin_scopes` rows is treated as `super` until scopes
are allocated, so the first admin is never locked out.

**Deploying this feature to the live DB:** run
`server/database/mysql/migrations/2026-12-24_admin_scopes.sql`
(idempotent; grants existing admins `super`) in phpMyAdmin **before**
uploading the new API build, then upload API + frontend and restart
the Node app.

## 🌐 cPanel Deployment

### 1. Database
- cPanel → MySQL Databases: create database + user, grant ALL on that DB.
- phpMyAdmin → select DB → Import `server/database/mysql/schema.sql`.
- Migrating existing Supabase data: `server/database/mysql/MIGRATION.md`.

### 2. API (Node.js app)
- Upload `server/` outside `public_html` (e.g. `~/dream-voyager-api`).
- `npm install --omit=dev && npm run build` (startup file `dist/src/index.js`).
- cPanel → Setup Node.js App: root = that folder, URL =
  `dreamvoyagerg.com/api`, startup file as above.
- Environment variables (Node.js app screen, restart after changes):
  `DB_HOST=localhost`, `DB_PORT=3306`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`,
  `JWT_SECRET` (long random), `PAYSTACK_SECRET_KEY`,
  `SMTP_HOST=mail.dreamvoyagerg.com`, `SMTP_PORT=465`, `SMTP_USER`,
  `SMTP_PASSWORD` (cPanel mailbox `noreply@dreamvoyagerg.com`;
  `RESEND_API_KEY` is the fallback if SMTP is unset),
  `EMAIL_FROM`, `SUPPORT_EMAIL`, `CLIENT_URL=https://dreamvoyagerg.com`,
  `NODE_ENV=production`. The server refuses to start in production
  without the DB vars + `JWT_SECRET`.

### 3. Client
- `cd client && npm run build` (no client env needed in production).
- Upload `client/dist/` contents to `public_html`, keeping `.htaccess`
  (SPA fallback + CSP/security headers). Directories 755, files 644 —
  including `index.html` itself.

### 4. Verify
- `https://dreamvoyagerg.com/api/packages` returns JSON (not HTML/500).
- Signup → login → booking → Paystack test payment → booking PAID.
- Admin login, Admin → Users/Bookings/Inquiries/Settings load.
- Support form submission appears in Admin → Inquiries.

## 🚀 Admin Dashboard Features

- **Dashboard** (`/admin`) - Overview and statistics
- **Bookings** (`/admin/bookings`) - Manage all bookings
- **Packages** (`/admin/packages`) - Manage travel packages
- **Users** (`/admin/users`) - Manage users and roles
- **Inquiries** (`/admin/inquiries`) - Website leads
- **Settings** (`/admin/settings`) - System settings
- **Admins** (`/admin/admins`, super only) - Allocate scoped admin roles (no secrets; env only)

## 🔒 Security Notes

1. **Strong admin password**; promote admins only via SQL/Admin → Users.
2. **HTTPS** everywhere; MySQL must not be exposed remotely.
3. **Secrets in env only** — never in the DB, client bundle, or git.
4. **Rotate** `JWT_SECRET`/DB password if ever exposed; rotating
   `JWT_SECRET` logs out access tokens (refresh still works).

## ❓ Troubleshooting

### "Access denied. Admin privileges required"
- Check `profiles.role = 'admin'` for that email in phpMyAdmin.
- Log out and back in after a role change.

### API returns HTML instead of JSON
- The Node app URL mapping (`/api`) or `.htaccess` SPA fallback is
  swallowing API paths. Check the Node.js app is running and restart it.

### "Failed to login"
- Check DB env vars in the Node.js app screen; restart after changes.
- Server logs: the Node app's stderr log in cPanel / `~/logs`.
