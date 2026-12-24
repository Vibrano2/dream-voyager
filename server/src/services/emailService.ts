import { Resend } from 'resend';
import nodemailer, { type Transporter } from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

// Email transport selection:
//   1. SMTP (cPanel mailbox, $0) when SMTP_HOST + SMTP_USER + SMTP_PASSWORD set
//   2. Resend when RESEND_API_KEY set
//   3. Unconfigured — sends return false so callers fail honestly (503),
//      never fake success.
export type EmailTransportKind = 'smtp' | 'resend' | 'none';

type Env = Record<string, string | undefined>;

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
}

export const smtpConfig = (env: Env = process.env): SmtpConfig | null => {
  const host = env.SMTP_HOST?.trim();
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASSWORD;
  if (!host || !user || !pass) return null;
  const parsedPort = Number.parseInt(env.SMTP_PORT ?? '', 10);
  const port = Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 465;
  // Implicit TLS on 465 by default; SMTP_SECURE=false forces STARTTLS (587),
  // SMTP_SECURE=true forces implicit TLS on any port.
  const secure = env.SMTP_SECURE === undefined ? port === 465 : env.SMTP_SECURE === 'true';
  return { host, port, secure, user, pass };
};

export const selectEmailTransport = (env: Env = process.env): EmailTransportKind => {
  if (smtpConfig(env)) return 'smtp';
  if (env.RESEND_API_KEY) return 'resend';
  return 'none';
};

export const emailConfigured = (env: Env = process.env): boolean =>
  selectEmailTransport(env) !== 'none';

const fromAddress = (env: Env = process.env): string =>
  env.EMAIL_FROM?.trim() || 'Dream Voyager <noreply@dreamvoyagerg.com>';

interface OutgoingMail {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
  // Marketing mail only: one-click unsubscribe URL (RFC 8058). When set,
  // List-Unsubscribe + List-Unsubscribe-Post headers are attached.
  // Transactional mail (booking/auth) must NOT set this.
  listUnsubscribeUrl?: string;
}

// RFC 8058 one-click headers for marketing mail.
export const listUnsubscribeHeaders = (url: string): Record<string, string> => ({
  'List-Unsubscribe': `<${url}>`,
  'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
});

// Cached transports, rebuilt if the relevant env changes.
let cachedSmtp: { signature: string; transporter: Transporter } | null = null;
let cachedResend: { key: string; client: Resend } | null = null;

const sendMail = async (mail: OutgoingMail, env: Env = process.env): Promise<boolean> => {
  const kind = selectEmailTransport(env);
  try {
    if (kind === 'smtp') {
      const config = smtpConfig(env)!;
      const signature = `${config.host}:${config.port}:${config.secure}:${config.user}`;
      if (!cachedSmtp || cachedSmtp.signature !== signature) {
        cachedSmtp = {
          signature,
          transporter: nodemailer.createTransport({
            host: config.host,
            port: config.port,
            secure: config.secure,
            auth: { user: config.user, pass: config.pass },
          }),
        };
      }
      await cachedSmtp.transporter.sendMail({
        from: fromAddress(env),
        to: mail.to,
        replyTo: mail.replyTo,
        subject: mail.subject,
        html: mail.html,
        headers: mail.listUnsubscribeUrl
          ? listUnsubscribeHeaders(mail.listUnsubscribeUrl) : undefined,
      });
      return true;
    }
    if (kind === 'resend') {
      const key = env.RESEND_API_KEY!;
      if (!cachedResend || cachedResend.key !== key) {
        cachedResend = { key, client: new Resend(key) };
      }
      const { error } = await cachedResend.client.emails.send({
        from: fromAddress(env),
        to: [mail.to],
        replyTo: mail.replyTo,
        subject: mail.subject,
        html: mail.html,
        headers: mail.listUnsubscribeUrl
          ? listUnsubscribeHeaders(mail.listUnsubscribeUrl) : undefined,
      });
      if (error) {
        console.error('[Email Service] Resend error:', error.message ?? 'send failed');
        return false;
      }
      return true;
    }
    console.warn('[Email Service] No email transport configured (SMTP_* or RESEND_API_KEY). Skipping email.');
    return false;
  } catch (error) {
    // Generic log only — never log credentials or full transport config.
    console.error('[Email Service] Send failed:', error instanceof Error ? error.message : 'unknown error');
    return false;
  }
};

interface BookingDetails {
  id: string;
  booking_reference: string;
  package_title?: string;
  travel_date?: string;
  passengers?: number;
  total_amount?: number;
  // true only after payment has actually settled; otherwise the email must
  // not claim the booking is confirmed/paid.
  paid?: boolean;
}

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const sendBookingConfirmation = async (email: string, bookingDetails: BookingDetails) => {
  try {
    return await sendMail({
      to: email,
      subject: `${bookingDetails.paid ? 'Booking Confirmed' : 'Booking Received'} - ${escapeHtml(bookingDetails.booking_reference)}`,
      html: `
                <!DOCTYPE html>
                <html>
                <head>
                    <style>
                        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background: #0F172A; color: white; padding: 20px; text-align: center; }
                        .content { background: #f8f9fa; padding: 30px; }
                        .booking-details { background: white; padding: 20px; margin: 20px 0; border-radius: 8px; }
                        .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
                        .highlight { color: #D4AF37; font-weight: bold; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h1>✈️ Dream Voyager</h1>
                            <p>Your Journey Begins Here</p>
                        </div>
                        <div class="content">
                            <h2>${bookingDetails.paid ? 'Booking Confirmed!' : 'Booking Received'}</h2>
                            <p>${bookingDetails.paid ? 'Thank you for choosing Dream Voyager. Your payment was received and your booking is confirmed.' : 'Thank you for choosing Dream Voyager. We have received your booking request; it is confirmed once payment is completed (custom flight/hotel requests are first reviewed by our team).'}</p>
                            
                            <div class="booking-details">
                                <h3>Booking Details</h3>
                                <p><strong>Booking Reference:</strong> <span class="highlight">${escapeHtml(bookingDetails.booking_reference)}</span></p>
                                ${bookingDetails.package_title ? `<p><strong>Package:</strong> ${escapeHtml(bookingDetails.package_title)}</p>` : ''}
                                ${bookingDetails.travel_date ? `<p><strong>Travel Date:</strong> ${escapeHtml(bookingDetails.travel_date)}</p>` : ''}
                                ${bookingDetails.passengers ? `<p><strong>Passengers:</strong> ${escapeHtml(bookingDetails.passengers)}</p>` : ''}
                                ${bookingDetails.total_amount ? `<p><strong>Total Amount:</strong> ₦${bookingDetails.total_amount.toLocaleString()}</p>` : ''}
                            </div>
                            
                            <p>We'll send you more details about your trip soon. If you have any questions, please don't hesitate to contact us.</p>
                        </div>
                        <div class="footer">
                            <p>© 2024 Dream Voyager. All rights reserved.</p>
                            <p>Contact: info@dreamvoyagerg.com | +2349011DREAM VOY</p>
                        </div>
                    </div>
                </body>
                </html>
            `,
    });
  } catch (error) {
    console.error('[Email Service] Exception:', error instanceof Error ? error.message : 'unknown error');
    return false;
  }
};

interface InquiryDetails {
  type: string;
  name: string;
  email: string;
  phone?: string | null;
  subject?: string | null;
  message: string;
  details?: Record<string, string>;
}

// Notify the team about a new website inquiry. No-ops unless SUPPORT_EMAIL
// and an email transport are configured; inquiries are stored regardless.
export const sendInquiryNotification = async (inquiry: InquiryDetails) => {
  const to = process.env.SUPPORT_EMAIL;
  if (!to || !emailConfigured()) return false;

  const detailRows = Object.entries(inquiry.details ?? {})
    .map(([key, value]) => `<p><strong>${escapeHtml(key)}:</strong> ${escapeHtml(value)}</p>`)
    .join('');

  return sendMail({
    to,
    replyTo: inquiry.email,
    subject: `[${inquiry.type}] ${inquiry.subject || 'New website inquiry'} — ${inquiry.name}`,
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
        <h2>New ${escapeHtml(inquiry.type)} inquiry</h2>
        <p><strong>Name:</strong> ${escapeHtml(inquiry.name)}</p>
        <p><strong>Email:</strong> ${escapeHtml(inquiry.email)}</p>
        ${inquiry.phone ? `<p><strong>Phone:</strong> ${escapeHtml(inquiry.phone)}</p>` : ''}
        ${detailRows}
        <p><strong>Message:</strong></p>
        <p>${escapeHtml(inquiry.message).replace(/\n/g, '<br>')}</p>
      </div>
    `,
  });
};

// Verification / password-reset emails. Returns false when no transport is
// configured so callers can fail honestly (503) instead of faking success.
export const sendAuthEmail = async (
  email: string,
  kind: 'verify' | 'reset',
  link: string
): Promise<boolean> => {
  if (!emailConfigured()) return false;
  const isVerify = kind === 'verify';
  return sendMail({
    to: email,
    subject: isVerify ? 'Verify your Dream Voyager email' : 'Reset your Dream Voyager password',
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
        <h2>${isVerify ? 'Verify your email' : 'Password reset'}</h2>
        <p>${isVerify
          ? 'Confirm this email address for your Dream Voyager account. The link expires in 24 hours.'
          : 'Use this link to set a new password. It expires in 1 hour and can be used once. If you did not request this, ignore this email.'}</p>
        <p><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>
      </div>`,
  });
};

// Marketing/newsletter mail. Requires the subscriber's one-click
// unsubscribe URL — marketing mail without it must not be sent.
// (No marketing sends exist yet; this is the seam they must use.)
export const sendMarketingEmail = async (mail: {
  to: string;
  subject: string;
  html: string;
  unsubscribeUrl: string;
}): Promise<boolean> => {
  if (!mail.unsubscribeUrl) {
    console.error('[Email Service] Refusing marketing email without unsubscribe URL');
    return false;
  }
  return sendMail({
    to: mail.to,
    subject: mail.subject,
    html: mail.html,
    listUnsubscribeUrl: mail.unsubscribeUrl,
  });
};
