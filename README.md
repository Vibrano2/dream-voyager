# Dream Voyager ✈️🌍

**Dream Voyager** is a full-stack travel agency platform providing comprehensive booking, luxury travel package discovery, and customer inquiry features. Built with modern web technologies, it features an elegant user interface for clients and a powerful admin dashboard for agency management.

![Dream Voyager Preview](./client/public/favicon.svg)

## 🔗 Live Deployment
Production runs on cPanel at **[dreamvoyagerg.com](https://dreamvoyagerg.com)**:
the React build in `public_html`, the Express API as a cPanel Node.js
(Passenger) app proxied at same-origin `/api`, and MySQL on the same host.

## 🛠️ Tech Stack
- **Frontend**: React, TypeScript, Vite, Tailwind CSS
- **Backend**: Node.js, Express, TypeScript
- **Database / Auth**: MySQL (cPanel) + own auth (bcrypt passwords, JWT access tokens, rotating refresh tokens)
- **AI Integration**: OpenAI API (for the virtual travel assistant)

## ✨ Key Features
- **Booking System**: Users can browse and book luxury travel packages.
- **Inquiry Handling**: Built-in forms and email triggers (cPanel SMTP, Resend fallback) for customer inquiries.
- **Admin Dashboard**: Full CRM-style admin setup to manage bookings, packages, and users securely.
- **AI Virtual Assistant**: A smart travel assistant (via `/api/chat`). *(Note: Fully functional when an OpenAI API key is provided; otherwise, it degrades gracefully into a demo/mock mode.)*

## 🚀 Setup & Installation

### Prerequisites
- Node.js (v18 or higher)
- npm or yarn
- A MySQL database (local, or cPanel MySQL in production)
- (Optional) OpenAI API Key for the AI Chat feature

### 1. Clone the repository
```bash
git clone https://github.com/your-username/dream-voyager.git
cd dream-voyager
```

### 2. Backend Setup (Server)
```bash
cd server
npm install
```
Create a `.env` file in the `server` directory (see `server/.env.example` for the annotated list):
```env
PORT=5000
SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
PAYSTACK_SECRET_KEY=your_paystack_secret_key
RESEND_API_KEY=your_resend_api_key
NODE_ENV=development
CLIENT_URL=http://localhost:5173
OPENAI_API_KEY=your_openai_api_key_here
# Email: SMTP_HOST/SMTP_USER/SMTP_PASSWORD (cPanel mailbox, preferred)
# or RESEND_API_KEY fallback. Optional: EMAIL_FROM, SUPPORT_EMAIL (inquiry
# alerts), OPENAI_CHAT_MODEL, TRUST_PROXY=1 behind a proxy outside production
```
Run the server:
```bash
npm run dev
```

### 3. Frontend Setup (Client)
Open a new terminal and navigate to the client folder:
```bash
cd client
npm install
```
For local development create a `.env` file in the `client` directory:
```env
VITE_API_URL=http://localhost:5000/api
# NEVER put secret keys in the client .env — anything prefixed VITE_ is
# shipped to browsers. Server secrets go in server/.env only.
# Production needs no client env: the site calls same-origin /api.
```
Run the client:
```bash
npm run dev
```
The app will be available at `http://localhost:5173`.

## 🤖 Built with Antigravity
*This project was developed using an AI-native agentic coding workflow powered by **Antigravity** (Google DeepMind), showcasing the capability of autonomous coding agents in full-stack architecture, security auditing, and feature implementation.*

## 🌐 Production deployment (cPanel)

1. **MySQL**: cPanel → MySQL Databases → create DB + user (ALL privileges
   on that DB). phpMyAdmin → Import `server/database/mysql/schema.sql`.
   Migrating existing Supabase data: see `server/database/mysql/MIGRATION.md`.
2. **API**: upload `server/` outside `public_html` (e.g. `~/dream-voyager-api`),
   run `npm install --omit=dev && npm run build`. cPanel → Setup Node.js App:
   application root = that folder, startup file = `dist/src/index.js`,
   application URL = `dreamvoyagerg.com/api`. Set env vars there
   (`DB_*`, `JWT_SECRET`, `PAYSTACK_SECRET_KEY`, `SMTP_HOST`/`SMTP_USER`/`SMTP_PASSWORD`
   (or `RESEND_API_KEY` fallback),
   `EMAIL_FROM`, `SUPPORT_EMAIL`, `CLIENT_URL=https://dreamvoyagerg.com`,
   `NODE_ENV=production`). Restart the app after env changes.
3. **Client**: `cd client && npm run build`, upload `dist/` contents to
   `public_html` (keep `.htaccess`: SPA fallback + security headers; asset
   files 644, directories 755). The client calls same-origin `/api`.
4. **Verify**: `https://dreamvoyagerg.com/api/packages` returns JSON,
   signup/login work, Admin → Inquiries loads, Paystack test payment settles.
