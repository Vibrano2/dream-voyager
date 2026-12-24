import dotenv from 'dotenv'; // Restore import for usage below
dotenv.config(); // Run immediately
import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
// import dotenv from 'dotenv'; // Removed manual import
import bookingsRouter from './routes/bookings.js';
import paymentsRouter from './routes/payments.js';
import packagesRouter from './routes/packages.js';
import authRouter from './routes/auth.js';
import chatRouter from './routes/chat.js';
import { deliveriesRouter } from './routes/deliveries.js';
import { adminRouter } from './routes/admin.js';
import blogsRouter from './routes/blogs.js';
import inquiriesRouter from './routes/inquiries.js';
import { requireAuth, requireScope } from './middleware/auth.js';


// NOTE: never load client/.env here. Anything in the client env is
// browser-exposed by design; server secrets belong in server/.env only.

const app = express();
const PORT = process.env.PORT || 5000;

// Behind cPanel Passenger the socket IP is the proxy's; without trust proxy
// the rate limiter buckets every visitor together. Trust exactly one hop in
// production (or when TRUST_PROXY=1), never blindly in local dev.
if (process.env.NODE_ENV === 'production' || process.env.TRUST_PROXY === '1') {
    app.set('trust proxy', 1);
}

// Fail closed in production instead of running with placeholder credentials.
if (process.env.NODE_ENV === 'production') {
    const required = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_SECRET'];
    const missing = required.filter((name) => !process.env[name]);
    if (missing.length > 0) {
        throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
    }
}

// Security Middleware
app.use(helmet()); // Sets various HTTP headers for security
app.use(cors({
    origin: function (origin, callback) {
        const allowedOrigins = [
            'http://localhost:5173',
            'http://localhost:5175', // Added for fallback port
            'https://dream-voyager.vercel.app',
            'https://dreamvoyagerg.com',
            'https://www.dreamvoyagerg.com',
            process.env.CLIENT_URL
        ];
        // Allow requests with no origin (like mobile apps or curl requests)
        if (!origin) return callback(null, true);

        if (allowedOrigins.indexOf(origin) !== -1) {
            callback(null, true);
        } else {
            // No wildcard for *.vercel.app: anyone can deploy there.
            // Add a specific preview origin via CLIENT_URL if needed.
            callback(null, false);
        }
    },
    credentials: true
}));
// Capture the raw body so the Paystack webhook can verify its HMAC
// signature over exactly the bytes Paystack signed.
app.use(express.json({
    limit: '100kb',
    verify: (req: any, _res, buf) => { req.rawBody = buf; }
}));

// DDoS / Bot Protection: Rate Limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Limit each IP to 100 requests per windowMs
    message: 'Too many requests from this IP, please try again later.'
});
app.use('/api/', limiter);

// Credential endpoints get a much stricter budget (brute-force protection),
// and the public AI chat gets its own cap so it cannot drain the OpenAI bill.
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: { error: 'Too many attempts, please try again later.' }
});
const chatLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: { error: 'Too many messages, please try again later.' }
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/signup', authLimiter);
app.use('/api/auth/refresh', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth/reset-password', authLimiter);
app.use('/api/auth/verify-email', authLimiter);
app.use('/api/auth/resend-verification', authLimiter);
app.use('/api/chat', chatLimiter);
app.use('/api/inquiries', rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: { error: 'Too many submissions, please try again later.' }
}));

// Routes
app.use('/api/bookings', bookingsRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/packages', packagesRouter);
app.use('/api/auth', authRouter);
app.use('/api/chat', chatRouter);
app.use('/api/deliveries', deliveriesRouter);
app.use('/api/admin', adminRouter);
app.use('/api/blogs', blogsRouter);
app.use('/api/inquiries', inquiriesRouter);

app.get(['/', '/api', '/api/'], (req: Request, res: Response) => {
    res.json({ message: 'Dream Voyager API is secure and running' });
});

// Example protected route for testing
app.get('/api/admin-dashboard', requireAuth, requireScope('super'), (req: Request, res: Response) => {
    res.json({ message: 'Welcome to the Admin Dashboard' });
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    // Passenger (cPanel) passes PORT; app.listen on it is all it needs.
});
