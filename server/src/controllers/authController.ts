import { Request, Response } from 'express';
import { isEmail, cleanString } from '../utils/validate.js';
import {
    mysqlAuthRepo,
    signupUser,
    loginUser,
    refreshSession,
    logoutSession,
    createEmailVerificationToken,
    createPasswordResetToken,
    verifyEmailWithToken,
    resetPasswordWithToken,
    publicUser,
    AuthError,
    DEFAULT_ROLE,
} from '../services/authService.js';
import { sendAuthEmail, emailConfigured } from '../services/emailService.js';
import { loadScopes } from '../services/adminScopes.js';
import { verifyTurnstile } from '../services/turnstile.js';
import { loadSiteSettings } from '../services/siteSettings.js';
import { logSuspiciousAuth } from '../services/securityLog.js';

// Attach effective admin scopes so the client can render only the
// sections this admin may use. Server enforcement stays authoritative.
const withScopes = async (user: any) => ({
    ...user,
    scopes: await loadScopes(user.id, user.role || DEFAULT_ROLE),
});

const repo = mysqlAuthRepo;
const clientUrl = () => (process.env.CLIENT_URL || 'https://dreamvoyagerg.com').replace(/\/$/, '');

const handleAuthError = (res: Response, error: any, context: string) => {
    if (error instanceof AuthError) {
        return res.status(error.status).json({
            error: error.message,
            ...(error.code ? { code: error.code } : {}),
        });
    }
    console.error(`${context} error:`, error);
    return res.status(500).json({ error: 'Internal server error' });
};

// Best-effort verification email after signup; signup itself never fakes
// or fails on email delivery. /resend-verification reports 503 honestly
// when email is unconfigured.
const sendVerification = async (userId: string, email: string): Promise<boolean> => {
    if (!emailConfigured()) return false;
    const token = await createEmailVerificationToken(repo, userId);
    return sendAuthEmail(email, 'verify', `${clientUrl()}/verify-email?token=${token}`);
};

// @desc    Register a new user (always role 'customer')
export const signup = async (req: Request, res: Response) => {
    const { email, password, fullName, phone } = req.body ?? {};

    if (!isEmail(email) || !password || !cleanString(fullName, 120)) {
        return res.status(400).json({ error: 'Please provide a valid email, password, and full name' });
    }
    if (phone !== undefined && cleanString(phone, 30, false) === null) {
        return res.status(400).json({ error: 'Invalid phone number' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 200) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }
    try {
        const settings = await loadSiteSettings();
        if (!settings.allow_registration) {
            return res.status(403).json({
                error: 'Registration is currently closed',
                code: 'REGISTRATION_CLOSED',
            });
        }
    } catch (error) {
        console.error('Signup settings error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
    const turnstile = await verifyTurnstile(req.body?.turnstile_token, req.ip);
    if (!turnstile.ok) {
        logSuspiciousAuth({ event: 'signup_failed', email, ip: req.ip, reason: 'turnstile' });
        return res.status(400).json({ error: 'Bot verification failed. Please try again.' });
    }

    try {
        const { user, session } = await signupUser(repo, {
            email,
            password,
            fullName: cleanString(fullName, 120) as string,
            phone: phone ? cleanString(phone, 30, false) : null,
        });
        sendVerification(user.id, user.email)
            .catch((err) => console.error('Verification email failed:', err));

        res.status(201).json({
            message: 'User registered successfully',
            user: {
                id: user.id,
                email: user.email,
                role: DEFAULT_ROLE,
                full_name: user.full_name,
                scopes: [],
            },
            session,
        });
    } catch (error: any) {
        logSuspiciousAuth({ event: 'signup_failed', email, ip: req.ip, reason: error instanceof AuthError ? 'rejected' : 'error' });
        handleAuthError(res, error, 'Signup');
    }
};

// @desc    Authenticate user & get token
export const login = async (req: Request, res: Response) => {
    const { email, password } = req.body ?? {};

    if (!isEmail(email) || typeof password !== 'string' || !password || password.length > 200) {
        return res.status(400).json({ error: 'Please provide email and password' });
    }

    try {
        const settings = await loadSiteSettings();
        const { user, session } = await loginUser(repo, email, password, {
            requireEmailVerification: settings.require_email_verification,
        });
        res.json({
            message: 'Login successful',
            user: await withScopes(publicUser(user)),
            session,
        });
    } catch (error: any) {
        logSuspiciousAuth({ event: 'login_failed', email, ip: req.ip, reason: error instanceof AuthError ? 'invalid-credentials' : 'error' });
        handleAuthError(res, error, 'Login');
    }
};

// @desc    Rotate a refresh token for a fresh session
export const refresh = async (req: Request, res: Response) => {
    const refreshToken = req.body?.refresh_token;
    if (typeof refreshToken !== 'string' || !refreshToken || refreshToken.length > 500) {
        return res.status(400).json({ error: 'refresh_token is required' });
    }
    try {
        const { user, session } = await refreshSession(repo, refreshToken);
        res.json({ message: 'Token refreshed', user: await withScopes(publicUser(user)), session });
    } catch (error: any) {
        handleAuthError(res, error, 'Refresh');
    }
};

// @desc    Logout user (revokes the refresh-token family server-side)
export const logout = async (req: Request, res: Response) => {
    try {
        const refreshToken = req.body?.refresh_token;
        await logoutSession(repo, typeof refreshToken === 'string' ? refreshToken : undefined);
        res.json({ message: 'Logged out successfully' });
    } catch (error) {
        console.error('Logout error:', error);
        res.status(500).json({ error: 'Logout failed' });
    }
};

// @desc    Get current user profile
export const getProfile = async (req: Request, res: Response) => {
    try {
        const user = await repo.findUserById(req.user.id);
        if (!user) {
            return res.status(404).json({ error: 'Profile not found' });
        }
        res.json({
            user: {
                id: user.id,
                email: user.email,
                role: user.role,
                full_name: user.full_name,
                phone: user.phone,
                avatar_url: user.avatar_url,
                scopes: req.scopes ?? [],
            },
        });
    } catch (error) {
        console.error('Get profile error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Verify email with the token from the verification link
export const verifyEmail = async (req: Request, res: Response) => {
    const token = req.body?.token;
    if (typeof token !== 'string' || !token || token.length > 500) {
        return res.status(400).json({ error: 'Invalid or expired verification token' });
    }
    try {
        await verifyEmailWithToken(repo, token);
        res.json({ message: 'Email verified successfully' });
    } catch (error: any) {
        logSuspiciousAuth({ event: 'email_verify_failed', ip: req.ip, reason: 'invalid-token' });
        handleAuthError(res, error, 'Verify email');
    }
};

// @desc    Resend the verification email (authenticated)
export const resendVerification = async (req: Request, res: Response) => {
    try {
        if (!emailConfigured()) {
            return res.status(503).json({ error: 'Email is not configured on the server' });
        }
        const sent = await sendVerification(req.user.id, req.user.email);
        if (!sent) {
            return res.status(503).json({ error: 'Verification email could not be sent' });
        }
        res.json({ message: 'Verification email sent' });
    } catch (error) {
        console.error('Resend verification error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// @desc    Request a password-reset email. Response is identical whether
// or not the account exists (no enumeration); 503 when email unconfigured.
export const forgotPassword = async (req: Request, res: Response) => {
    const { email } = req.body ?? {};
    if (!isEmail(email)) {
        return res.status(400).json({ error: 'Please provide a valid email' });
    }
    if (!emailConfigured()) {
        return res.status(503).json({ error: 'Email is not configured on the server' });
    }
    // Fire and forget: lookup, token creation and sending all happen
    // after the response, so response timing cannot reveal whether
    // the account exists. Failures are logged, never surfaced (a
    // different response for real accounts would be an oracle).
    void (async () => {
        const user = await repo.findUserByEmail(email.toLowerCase());
        if (!user) return;
        const token = await createPasswordResetToken(repo, user.id);
        await sendAuthEmail(user.email, 'reset', `${clientUrl()}/reset-password?token=${token}`);
    })().catch((error) => {
        logSuspiciousAuth({ event: 'forgot_password_failed', email, ip: req.ip, reason: 'error' });
        console.error('Forgot password error:', error);
    });
    res.json({ message: 'If an account exists for that email, a reset link has been sent' });
};

// @desc    Set a new password with a reset token (single-use, 1h)
export const resetPassword = async (req: Request, res: Response) => {
    const { token, password } = req.body ?? {};
    if (typeof token !== 'string' || !token || token.length > 500) {
        return res.status(400).json({ error: 'Invalid or expired reset token' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 200) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }
    try {
        await resetPasswordWithToken(repo, token, password);
        res.json({ message: 'Password updated successfully' });
    } catch (error: any) {
        logSuspiciousAuth({ event: 'password_reset_failed', ip: req.ip, reason: 'invalid-token' });
        handleAuthError(res, error, 'Reset password');
    }
};
