import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fallbackReply } from '../src/routes/chat.js';

// Dream Bot rule-based fallback (used when no Gemini key is configured).
// Owner screenshot 2026-12-30: bot replied demo mode to everything.

test('chat fallback: Dubai intent gives packages, visa guide and quote path', () => {
    const reply = fallbackReply('I want to go to Dubai');
    assert.match(reply, /Dubai/);
    assert.match(reply, /dreamvoyagerg\.com\/packages/);
    assert.match(reply, /blog\.dreamvoyagerg\.com\/dubai-visa-guide-for-nigerians/);
    assert.match(reply, /info@dreamvoyagerg\.com/);
    assert.doesNotMatch(reply, /demo mode/i);
});

test('chat fallback: contact intent gives email and support page', () => {
    const reply = fallbackReply('How do I contact support');
    assert.match(reply, /info@dreamvoyagerg\.com/);
    assert.match(reply, /dreamvoyagerg\.com\/support/);
    assert.doesNotMatch(reply, /demo mode/i);
});

test('chat fallback: study intent beats general visa intent', () => {
    const reply = fallbackReply('I need a student visa for Canada');
    assert.match(reply, /dreamvoyagerg\.com\/study-visa/);
    assert.match(reply, /blog\.dreamvoyagerg\.com/);
});

test('chat fallback: default asks destination, dates and travellers', () => {
    const reply = fallbackReply('Something else entirely');
    assert.match(reply, /destination/);
    assert.match(reply, /travel dates/);
    assert.match(reply, /number of travellers/);
    assert.match(reply, /dreamvoyagerg\.com\/support/);
    assert.match(reply, /info@dreamvoyagerg\.com/);
});

test('chat fallback: no em dashes, real phone only, no invented prices', () => {
    const samples = [
        'I want to go to Dubai', 'How do I contact support', 'student visa',
        'honeymoon in Maldives', 'corporate travel', 'Schengen visa',
        'cheap flights', 'hotel in London', 'how do I pay', 'book a trip',
        'how much is a package', 'blog', 'hello', 'thanks', 'xyz',
    ];
    for (const sample of samples) {
        const reply = fallbackReply(sample);
        assert.ok(reply.length > 20, sample);
        assert.doesNotMatch(reply, /—/, sample);
        assert.doesNotMatch(reply, /DREAM VOY/, sample);
        assert.doesNotMatch(reply, /₦|\$\s?\d/, sample);
        assert.doesNotMatch(reply, /demo mode/i, sample);
    }
});
