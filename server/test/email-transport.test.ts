import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    selectEmailTransport, smtpConfig, emailConfigured,
} from '../src/services/emailService.js';

const smtpEnv = {
    SMTP_HOST: 'mail.dreamvoyagerg.com',
    SMTP_USER: 'noreply@dreamvoyagerg.com',
    SMTP_PASSWORD: 'test-password',
};

test('SMTP preferred when SMTP_* and Resend both set', () => {
    assert.equal(selectEmailTransport({ ...smtpEnv, RESEND_API_KEY: 're_test' }), 'smtp');
    assert.equal(emailConfigured({ ...smtpEnv, RESEND_API_KEY: 're_test' }), true);
});

test('Resend fallback when SMTP incomplete', () => {
    assert.equal(selectEmailTransport({ RESEND_API_KEY: 're_test' }), 'resend');
    assert.equal(
        selectEmailTransport({ SMTP_HOST: 'mail.dreamvoyagerg.com', RESEND_API_KEY: 're_test' }),
        'resend',
    );
    assert.equal(
        selectEmailTransport({ ...smtpEnv, SMTP_PASSWORD: '', RESEND_API_KEY: 're_test' }),
        'resend',
    );
});

test('none when nothing configured', () => {
    assert.equal(selectEmailTransport({}), 'none');
    assert.equal(emailConfigured({}), false);
    assert.equal(smtpConfig({ SMTP_HOST: 'mail.dreamvoyagerg.com' }), null);
});

test('smtp defaults: port 465 implicit TLS', () => {
    const config = smtpConfig(smtpEnv);
    assert.equal(config?.port, 465);
    assert.equal(config?.secure, true);
});

test('smtp 587 STARTTLS, explicit secure overrides', () => {
    assert.equal(smtpConfig({ ...smtpEnv, SMTP_PORT: '587' })?.secure, false);
    assert.equal(
        smtpConfig({ ...smtpEnv, SMTP_PORT: '587', SMTP_SECURE: 'false' })?.secure, false);
    assert.equal(
        smtpConfig({ ...smtpEnv, SMTP_PORT: '465', SMTP_SECURE: 'false' })?.secure, false);
    assert.equal(
        smtpConfig({ ...smtpEnv, SMTP_PORT: '2525', SMTP_SECURE: 'true' })?.secure, true);
    assert.equal(smtpConfig({ ...smtpEnv, SMTP_PORT: 'not-a-port' })?.port, 465);
});
