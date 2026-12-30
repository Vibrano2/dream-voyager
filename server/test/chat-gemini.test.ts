import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatReply, geminiReply, fallbackReply, DEFAULT_GEMINI_MODEL } from '../src/routes/chat.js';

// Dream Bot on Google AI (Gemini). Fetch is mocked, no real key or network.

function jsonResponse(body: unknown, ok = true, status = 200): Response {
    return {
        ok,
        status,
        json: async () => body,
    } as Response;
}

test('gemini: success returns model text, sends system prompt, history roles and key header', async () => {
    let seenUrl = '';
    let seenInit: any;
    const fetchImpl = (async (url: any, init: any) => {
        seenUrl = String(url);
        seenInit = init;
        return jsonResponse({
            candidates: [{ content: { parts: [{ text: 'Dubai is a great choice, tell me your dates.' }] } }],
        });
    }) as typeof fetch;

    const reply = await geminiReply(
        'I want to go to Dubai',
        [
            { sender: 'bot', text: 'Hello' },
            { sender: 'user', text: 'Hi there' },
        ],
        'test-key',
        fetchImpl,
    );

    assert.equal(reply, 'Dubai is a great choice, tell me your dates.');
    assert.match(seenUrl, new RegExp(`generativelanguage\\.googleapis\\.com/v1beta/models/${DEFAULT_GEMINI_MODEL}:generateContent`));
    assert.equal(seenInit.headers['x-goog-api-key'], 'test-key');
    const body = JSON.parse(seenInit.body);
    assert.match(body.systemInstruction.parts[0].text, /\+234 9011 283 505/);
    assert.match(body.systemInstruction.parts[0].text, /DEMO/);
    assert.deepEqual(body.contents.map((c: any) => c.role), ['model', 'user', 'user']);
    assert.equal(body.contents[2].parts[0].text, 'I want to go to Dubai');
});

test('gemini: em dashes in model text are replaced', async () => {
    const fetchImpl = (async () => jsonResponse({
        candidates: [{ content: { parts: [{ text: 'Great trip — let us plan it.' }] } }],
    })) as typeof fetch;
    const reply = await geminiReply('Dubai', undefined, 'test-key', fetchImpl);
    assert.ok(reply);
    assert.doesNotMatch(reply, /—/);
});

test('gemini: HTTP error, empty reply and network failure all return null', async () => {
    const httpError = (async () => jsonResponse({ error: 'nope' }, false, 429)) as typeof fetch;
    assert.equal(await geminiReply('Dubai', undefined, 'test-key', httpError), null);

    const empty = (async () => jsonResponse({ candidates: [] })) as typeof fetch;
    assert.equal(await geminiReply('Dubai', undefined, 'test-key', empty), null);

    const boom = (async () => { throw new Error('network down'); }) as typeof fetch;
    assert.equal(await geminiReply('Dubai', undefined, 'test-key', boom), null);
});

test('chatReply: no key uses rule-based fallback, never demo mode', async () => {
    const savedGemini = process.env.GEMINI_API_KEY;
    const savedGoogle = process.env.GOOGLE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_AI_API_KEY;
    try {
        const reply = await chatReply('How do I contact support', undefined, (async () => {
            throw new Error('fetch must not be called without a key');
        }) as typeof fetch);
        assert.equal(reply, fallbackReply('How do I contact support'));
        assert.match(reply, /\+234 9011 283 505/);
        assert.doesNotMatch(reply, /demo mode/i);
    } finally {
        if (savedGemini !== undefined) process.env.GEMINI_API_KEY = savedGemini;
        if (savedGoogle !== undefined) process.env.GOOGLE_AI_API_KEY = savedGoogle;
    }
});

test('chatReply: Gemini failure falls back to rule-based reply', async () => {
    const savedGemini = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'test-key';
    try {
        const reply = await chatReply(
            'I want to go to Dubai',
            undefined,
            (async () => jsonResponse({}, false, 500)) as typeof fetch,
        );
        assert.equal(reply, fallbackReply('I want to go to Dubai'));
    } finally {
        if (savedGemini === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = savedGemini;
    }
});
