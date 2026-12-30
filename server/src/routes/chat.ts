import express, { Request, Response } from 'express';
import OpenAI from 'openai';

const router = express.Router();

// Initialize OpenAI
// Note: In production, ensure OPENAI_API_KEY is in your .env file
// OpenAI initialization moved to request handler to support late-binding .env check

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
- If you don't know something, ask them to contact our support team at info@dreamvoyagerg.com or https://dreamvoyagerg.com/support.
- Do NOT make up fake flight schedules or specific visa guarantee promises.
`;

const SUPPORT = 'info@dreamvoyagerg.com';
const PHONE = '+234 9011 283 505';
const SITE = 'https://dreamvoyagerg.com';

// Rule-based replies used when OPENAI_API_KEY is not configured, so Dream Bot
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

router.post('/', async (req: Request, res: Response) => {
    try {
        const { message, history } = req.body ?? {};

        if (typeof message !== 'string' || !message.trim() || message.length > 1000) {
            return res.status(400).json({ error: 'Message is required (max 1000 characters)' });
        }
        if (history !== undefined && !Array.isArray(history)) {
            return res.status(400).json({ error: 'Invalid history' });
        }

        // Get API key at runtime to ensure all .env files are loaded
        const apiKey = process.env.OPENAI_API_KEY || '';

        // No AI key: answer with the rule-based fallback instead of a
        // demo-mode dead end.
        if (!apiKey) {
            return res.json({ response: fallbackReply(message) });
        }

        const openai = new OpenAI({
            apiKey: apiKey,
        });

        // Construct messages array for OpenAI
        const messages: any[] = [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "assistant", content: "Understood. I am ready to assist Dream Voyager customers with luxury travel inquiries, visa assistance, and package details." },
            ...(history || []).slice(-10).map((msg: any) => ({
                role: msg?.sender === 'user' ? 'user' : 'assistant',
                content: typeof msg?.text === 'string' ? msg.text.slice(0, 1000) : ''
            })).filter((msg: any) => msg.content),
            { role: "user", content: message }
        ];

        const completion = await openai.chat.completions.create({
            messages: messages,
            model: process.env.OPENAI_CHAT_MODEL || "gpt-3.5-turbo",
            max_tokens: 400,
            temperature: 0.7,
        });

        const text = completion.choices[0].message.content;

        res.json({ response: text });

    } catch (error) {
        console.error('AI Chat Error:', error);
        res.status(500).json({ error: 'Failed to generate response' });
    }
});

export default router;
