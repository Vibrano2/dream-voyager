// Error-tracking seam (checklist 09). No Sentry account/DSN exists yet,
// so this is a small env-gated capture module instead of the full
// @sentry/node dependency:
// - SENTRY_DSN unset: captureException is a no-op (returns sent:false).
// - SENTRY_DSN set: POSTs a minimal Sentry envelope over fetch.
// Either way, context is scrubbed first: auth headers, cookies,
// passwords, tokens and API keys never leave the server.

type Env = Record<string, string | undefined>;
type FetchFn = typeof fetch;

const SENSITIVE_KEY = /password|passwd|token|secret|authorization|cookie|api[-_]?key|credential/i;

export const scrubValue = (value: unknown, depth = 0): unknown => {
    if (depth > 6) return '[truncated]';
    if (Array.isArray(value)) return value.map((v) => scrubValue(v, depth + 1));
    if (value && typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
            out[key] = SENSITIVE_KEY.test(key) ? '[redacted]' : scrubValue(val, depth + 1);
        }
        return out;
    }
    if (typeof value === 'string' && value.length > 2000) return value.slice(0, 2000);
    return value;
};

export interface SentryTarget { envelopeUrl: string; publicKey: string }

export const parseSentryDsn = (dsn: string | undefined): SentryTarget | null => {
    if (!dsn) return null;
    try {
        const url = new URL(dsn);
        const projectId = url.pathname.replace(/\//g, '');
        if (!url.username || !projectId) return null;
        return {
            envelopeUrl: `${url.protocol}//${url.host}/api/${projectId}/envelope/`,
            publicKey: url.username,
        };
    } catch {
        return null;
    }
};

export const buildSentryEvent = (
    error: unknown,
    context: Record<string, unknown> = {},
    env: Env = process.env
): Record<string, unknown> => ({
    event_id: crypto.randomUUID().replace(/-/g, ''),
    timestamp: new Date().toISOString(),
    platform: 'node',
    level: 'error',
    environment: env.NODE_ENV || 'development',
    exception: {
        values: [{
            type: error instanceof Error ? error.name : 'Error',
            value: error instanceof Error ? error.message.slice(0, 500) : String(error).slice(0, 500),
        }],
    },
    extra: scrubValue(context),
});

export interface CaptureResult { sent: boolean; reason?: string }

export const captureException = async (
    error: unknown,
    context: Record<string, unknown> = {},
    env: Env = process.env,
    fetchFn: FetchFn = fetch
): Promise<CaptureResult> => {
    const target = parseSentryDsn(env.SENTRY_DSN);
    if (!target) return { sent: false, reason: 'SENTRY_DSN not configured' };
    try {
        const event = buildSentryEvent(error, context, env);
        const envelope = [
            JSON.stringify({ event_id: event.event_id, sent_at: new Date().toISOString() }),
            JSON.stringify({ type: 'event' }),
            JSON.stringify(event),
        ].join('\n');
        const response = await fetchFn(target.envelopeUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-sentry-envelope',
                'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${target.publicKey}, sentry_client=dreamvoyager-seam/1.0`,
            },
            body: envelope,
            signal: AbortSignal.timeout(5000),
        });
        return response.ok
            ? { sent: true }
            : { sent: false, reason: `sentry-http-${response.status}` };
    } catch {
        return { sent: false, reason: 'sentry-unreachable' };
    }
};
