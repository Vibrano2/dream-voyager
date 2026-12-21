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
- Contact info: +2349011DREAM VOY, info@dreamvoyagerg.com

Guidelines:
- Be helpful, polite, and enthusiastic about travel.
- Keep responses concise and easy to read.
- If asked about prices, give a general range or refer them to specific packages on the site.
- If you don't know something, ask them to contact our support team.
- Do NOT make up fake flight schedules or specific visa guarantee promises.
`;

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

        // Check if API key is configured
        if (!apiKey) {
            console.warn('OpenAI API Key not configured at request time');
            // Mock response for dev/demo if key is missing
            return res.json({
                response: "I'm currently in demo mode as my AI brain hasn't been fully connected yet! Please contact support for immediate assistance."
            });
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
