import { Resend } from 'resend';
import dotenv from 'dotenv';

dotenv.config();

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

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
    if (!process.env.RESEND_API_KEY || !resend) {
      console.warn('[Email Service] RESEND_API_KEY not configured. Skipping email.');
      return false;
    }

    const { data, error } = await resend.emails.send({
      from: process.env.EMAIL_FROM || 'Dream Voyager <onboarding@resend.dev>',
      to: [email],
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

    if (error) {
      console.error('[Email Service] Error:', error);
      return false;
    }

    return true;
  } catch (error) {
    console.error('[Email Service] Exception:', error);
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
// and RESEND_API_KEY are configured; inquiries are stored regardless.
export const sendInquiryNotification = async (inquiry: InquiryDetails) => {
  const to = process.env.SUPPORT_EMAIL;
  if (!to || !process.env.RESEND_API_KEY || !resend) return false;

  const detailRows = Object.entries(inquiry.details ?? {})
    .map(([key, value]) => `<p><strong>${escapeHtml(key)}:</strong> ${escapeHtml(value)}</p>`)
    .join('');

  const { error } = await resend.emails.send({
    from: process.env.EMAIL_FROM || 'Dream Voyager <onboarding@resend.dev>',
    to: [to],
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

  if (error) {
    console.error('[Email Service] Inquiry notification error:', error);
    return false;
  }
  return true;
};

// Verification / password-reset emails. Returns false when Resend is not
// configured so callers can fail honestly (503) instead of faking success.
export const emailConfigured = (): boolean => Boolean(process.env.RESEND_API_KEY && resend);

export const sendAuthEmail = async (
  email: string,
  kind: 'verify' | 'reset',
  link: string
): Promise<boolean> => {
  if (!emailConfigured() || !resend) return false;
  const isVerify = kind === 'verify';
  const { error } = await resend.emails.send({
    from: process.env.EMAIL_FROM || 'Dream Voyager <onboarding@resend.dev>',
    to: [email],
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
  if (error) {
    console.error('[Email Service] Auth email error:', error);
    return false;
  }
  return true;
};
