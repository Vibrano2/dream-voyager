import express, { Request, Response } from 'express';

const router = express.Router();

// Dream Bot AI provider: Google AI (Gemini) generateContent REST API via
// built-in fetch, no extra dependency. Set GEMINI_API_KEY (or the alias
// GOOGLE_AI_API_KEY) in the server env. Without a key, or on any API
// error, timeout or empty reply, the rule-based fallbackReply answers.

// System prompt to give the AI context about Dream Voyager
const SYSTEM_PROMPT = `
You are the AI assistant for Dream Voyager, a premium travel agency specializing in luxury travel experiences.
Your role is to help customers find their perfect trip, answer questions about our packages, and provide visa assistance information.

Key Information about Dream Voyager:
- We offer luxury packages to Dubai, Europe, Africa, Asia, and Americas.
- We have a special "Study Visa Assist" program for students.
- We provide corporate travel solutions and honeymoon packages.
- Our brand values are: Premium, Reliable, and Personalized.
- Contact info: +234 9011 283 505, info@dreamvoyagerg.com, support page https://dreamvoyagerg.com/support
- Blog: https://blog.dreamvoyagerg.com

Guidelines:
- Be helpful, polite, and enthusiastic about travel.
- Keep responses concise and easy to read.
- Never use em dashes. Use commas, colons or hyphens.
- If asked about prices, never invent a price or a price range. Packages are being prepared, and the team confirms the final price before payment. Refer them to https://dreamvoyagerg.com/packages and the support page for a quote.
- Packages labelled DEMO on the site are preview examples only, not for sale. Never present a demo package or its example price as a real offer.
- Link the relevant page or blog guide when it helps: /packages, /flights, /hotels, /visa, /study-visa, /honeymoon, /corporate, /support on dreamvoyagerg.com, and https://blog.dreamvoyagerg.com.
- If you don't know something, ask them to contact our support team at info@dreamvoyagerg.com or https://dreamvoyagerg.com/support.
- Do NOT make up fake flight schedules or specific visa guarantee promises.
`;

const SUPPORT = 'info@dreamvoyagerg.com';
const PHONE = '+234 9011 283 505';
const SITE = 'https://dreamvoyagerg.com';

// Rule-based replies used when no Gemini key is configured, so Dream Bot
// still helps instead of repeating a demo-mode message. Honest by design:
// no invented prices, packages are being prepared, the team confirms the
// final price before payment.
export function fallbackReply(message: string): string {
    const text = ` ${message.toLowerCase()} `;
    const has = (...words: string[]) =>
        words.some((w) => new RegExp(`\\b${w}\\b`).test(text));

    if (has('contact', 'support', 'phone', 'email', 'whatsapp', 'call', 'reach')) {
        return `You can call our team on ${PHONE}, email ${SUPPORT}, or send a message through our support page: ${SITE}/support. Tell us your destination, travel dates and number of travellers, and the team will reply with options and a confirmed price before you pay.`;
    }
    if (has('study', 'student', 'students', 'school', 'university', 'scholarship', 'scholarships', 'cas')) {
        return `For study abroad, start here: ${SITE}/study-visa. We help with choosing a country and university, your documents and your visa application steps. We also have guides on our blog: https://blog.dreamvoyagerg.com (search for Canada study permit, UK student visa and scholarships). Send your preferred country, course and intake through ${SITE}/support or ${SUPPORT}, and the team will guide you.`;
    }
    if (has('dubai', 'uae', 'emirates')) {
        return `Dubai is one of our most requested trips. Our Dubai packages are being prepared, so there is no fixed price to quote yet: the team confirms live flight, hotel and visa costs for your dates before you pay. See ${SITE}/packages and our Dubai visa guide at https://blog.dreamvoyagerg.com/dubai-visa-guide-for-nigerians/. Share your travel dates and number of travellers via ${SITE}/support or ${SUPPORT} and we will prepare a quote.`;
    }
    if (has('honeymoon', 'wedding', 'romantic', 'couple', 'couples')) {
        return `Congratulations. For honeymoon planning, see ${SITE}/honeymoon and our checklist at https://blog.dreamvoyagerg.com/honeymoon-planning-checklist-nigerian-couples/. Packages are being prepared and the team confirms the final price before payment. Tell us your dates, budget range and dream destination via ${SITE}/support or ${SUPPORT}.`;
    }
    if (has('corporate', 'business', 'company', 'office', 'conference')) {
        return `For corporate travel, see ${SITE}/corporate. We help businesses plan flights, hotels and budgets for staff trips. Send your company details, destinations and dates through ${SITE}/support or ${SUPPORT}, and the team will prepare options with a confirmed price before payment.`;
    }
    if (has('visa', 'visas', 'passport', 'embassy', 'schengen')) {
        return `We assist with visa applications and document checks. Start at ${SITE}/visa, and read our guides at https://blog.dreamvoyagerg.com (Dubai, Schengen, UK and US visitor visas). Visa rules change often and approval is never guaranteed, so the team will confirm current requirements for your case. Contact ${SUPPORT} or ${SITE}/support with your destination and travel dates.`;
    }
    if (has('flight', 'flights', 'ticket', 'tickets', 'airline', 'fly')) {
        return `For flights, see ${SITE}/flights. Flight prices change with dates and availability, so we do not quote a fixed fare here: the team checks live options and confirms the final price before you pay. Send your route, dates and number of travellers via ${SITE}/support or ${SUPPORT}.`;
    }
    if (has('hotel', 'hotels', 'accommodation', 'stay', 'resort')) {
        return `For hotels and stays, see ${SITE}/hotels. Tell us the city, check-in and check-out dates, and number of guests, and the team will confirm live availability and the final price before payment. Contact ${SUPPORT} or ${SITE}/support.`;
    }
    if (has('payment', 'pay', 'paystack', 'transfer', 'card', 'deposit')) {
        return `Payment is only taken after the team confirms your trip details and final price. You will never be asked to pay for an unconfirmed trip. If you have a booking or payment question, email ${SUPPORT} or use ${SITE}/support and include your booking reference if you have one.`;
    }
    if (has('book', 'booking', 'reserve', 'reservation', 'order')) {
        return `To book, browse ${SITE}/packages or tell us where you want to go. Packages are being prepared, so for now send your destination, dates and number of travellers through ${SITE}/support or ${SUPPORT}. The team confirms availability and the final price before you pay anything.`;
    }
    if (has('package', 'packages', 'price', 'prices', 'cost', 'how much', 'quote', 'deal', 'deals', 'offer', 'offers', 'tour', 'tours', 'trip', 'trips', 'travel', 'holiday', 'vacation')) {
        return `Our packages are being prepared at ${SITE}/packages, so I cannot quote a fixed price yet. Prices depend on your destination, dates, flights and hotel, and the team confirms the final price before payment. Share those details via ${SITE}/support or ${SUPPORT} and we will prepare a quote. You can also read trip guides at https://blog.dreamvoyagerg.com.`;
    }
    if (has('blog', 'article', 'articles', 'guide', 'guides', 'read')) {
        return `Our travel blog is at https://blog.dreamvoyagerg.com. It has guides on Dubai, Schengen, UK and US visas, study visas and scholarships, honeymoons, Zanzibar, South Africa, flights and travel insurance.`;
    }
    if (has('thank', 'thanks', 'great', 'nice', 'okay', 'ok')) {
        return `You are welcome. If you are planning a trip, tell me your destination and dates, or contact the team at ${SUPPORT} or ${SITE}/support for a quote.`;
    }
    if (has('hello', 'hi', 'hey', 'good morning', 'good afternoon', 'good evening')) {
        return `Hello, welcome to Dream Voyager. I can help with packages, flights, hotels, visas, study abroad, honeymoons and corporate travel. Where would you like to go, and when?`;
    }
    return `I can help with that. To give you accurate options, please share your destination, travel dates and number of travellers. You can also send the details through our support page ${SITE}/support or by email to ${SUPPORT}, and the team will reply with a quote. The final price is always confirmed before you pay.`;
}

type ChatHistoryItem = { sender?: unknown; text?: unknown };
type FetchImpl = typeof fetch;

export const DEFAULT_GEMINI_MODEL = 'gemini-3.1-flash-lite'; // fast lite model, ~1-3s live 2026-12-30; 3.8-flash was 503/high-demand and 15-45s. No thinkingConfig: thinkingBudget hangs or 400s on lite models.

// Ask Gemini for a reply. Returns null on any failure (HTTP error,
// timeout, malformed or empty response) so the caller can fall back to
// the rule-based reply. The bot must never show demo mode or a 500 for a
// normal message.
export async function geminiReply(
    message: string,
    history: ChatHistoryItem[] | undefined,
    apiKey: string,
    fetchImpl: FetchImpl = fetch,
): Promise<string | null> {
    const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
    const contents = [
        ...(history || []).slice(-10)
            .map((msg) => ({
                role: msg?.sender === 'user' ? 'user' : 'model',
                parts: [{ text: typeof msg?.text === 'string' ? msg.text.slice(0, 1000) : '' }],
            }))
            .filter((msg) => msg.parts[0].text),
        { role: 'user', parts: [{ text: message }] },
    ];

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
        const res = await fetchImpl(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-goog-api-key': apiKey,
                },
                body: JSON.stringify({
                    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
                    contents,
                    generationConfig: { maxOutputTokens: 800, temperature: 0.7 },
                }),
                signal: controller.signal,
            },
        );
        if (!res.ok) {
            console.warn(`Gemini chat request failed with status ${res.status}`);
            return null;
        }
        const data: any = await res.json().catch(() => null);
        const parts = data?.candidates?.[0]?.content?.parts;
        const text = Array.isArray(parts)
            ? parts.map((part: any) => (typeof part?.text === 'string' ? part.text : '')).join('').trim()
            : '';
        if (!text) return null;
        // Owner rule: no em dashes in site copy, including bot replies.
        return text.replace(/\s*—\s*/g, ', ');
    } catch (error) {
        console.warn('Gemini chat request error, using fallback reply:', error instanceof Error ? error.name : 'unknown');
        return null;
    } finally {
        clearTimeout(timeout);
    }
}

// Full reply path: Gemini when a key is configured, rule-based fallback
// otherwise or when Gemini fails.
export async function chatReply(
    message: string,
    history: ChatHistoryItem[] | undefined,
    fetchImpl: FetchImpl = fetch,
): Promise<string> {
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '';
    if (!apiKey) return fallbackReply(message);
    const aiReply = await geminiReply(message, history, apiKey, fetchImpl);
    return aiReply ?? fallbackReply(message);
}

router.post('/', async (req: Request, res: Response) => {
    const { message, history } = req.body ?? {};

    if (typeof message !== 'string' || !message.trim() || message.length > 1000) {
        return res.status(400).json({ error: 'Message is required (max 1000 characters)' });
    }
    if (history !== undefined && !Array.isArray(history)) {
        return res.status(400).json({ error: 'Invalid history' });
    }

    try {
        const response = await chatReply(message, history);
        return res.json({ response });
    } catch (error) {
        // Last-resort guard: a normal message always gets an answer.
        console.error('AI Chat Error:', error);
        return res.json({ response: fallbackReply(message) });
    }
});

export default router;
