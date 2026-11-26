import { createHmac } from 'node:crypto';
import { resolve } from '$app/paths';
import type { RequestEvent } from '@sveltejs/kit';
import { database, RelayError } from './db';
import { newPilot, pilotBoard } from './board';
import { cookieName, identity, logout, recover, register, sessionSeconds } from './identity';
import { secretFormat, trimLegacy } from './recovery';
import { issueRun, submitRun } from './ranked';

const bodyLimit = 196608;
const headers = { 'cache-control': 'no-store' };
let activeRequests = 0;
type Event = RequestEvent;
const localHost = new Set(['localhost', '127.0.0.1', '[::1]']);
const localAddress = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function policy(event: Event, write: boolean) {
    const { request, url } = event;
    const configured = process.env.EUPHORIA_ORIGIN;
    const local = process.env.EUPHORIA_ALLOW_LOCAL === '1' && localHost.has(url.hostname) && localAddress.has(event.getClientAddress());
    // The Node adapter assumes HTTPS when no origin or proxy scheme is configured.
    const origin = configured?.replace(/\/$/, '') ?? (local ? `http://${url.host}` : '');
    if (!origin || (!origin.startsWith('https://') && !local)) throw new RelayError(503, 'Configure the public HTTPS origin for ranked play.');
    if (['cross-site', 'same-site'].includes(request.headers.get('sec-fetch-site') ?? '')
        || (request.headers.has('origin') && request.headers.get('origin') !== origin)) {
        throw new RelayError(403, 'Different origins cannot access the relay.');
    }
    if (write && request.headers.get('origin') !== origin) throw new RelayError(403, 'An explicit same-origin request is required.');
    return { path: resolve('/'), httpOnly: true as const, secure: origin.startsWith('https://'), sameSite: 'strict' as const };
}

async function readJson(request: Request, fields: string[]) {
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
        throw new RelayError(415, 'Use JSON for this request.');
    }
    if (Number(request.headers.get('content-length')) > bodyLimit) throw new RelayError(413, 'The request exceeds the relay limit.');
    const reader = request.body?.getReader();
    let deadlinePassed = false;
    const deadline = setTimeout(() => {
        deadlinePassed = true;
        void reader?.cancel().catch(() => {});
    }, 5000);
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let size = 0;
    let raw = '';
    let body: unknown;
    try {
        while (reader) {
            const part = await reader.read();
            if (part.done) break;
            size += part.value.byteLength;
            if (size > bodyLimit) {
                void reader.cancel().catch(() => {});
                throw new RelayError(413, 'The request exceeds the relay limit.');
            }
            raw += decoder.decode(part.value, { stream: true });
        }
        if (deadlinePassed) throw new RelayError(408, 'The request record timed out.');
        raw += decoder.decode();
        let depth = 0;
        for (const [part] of raw.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/gs)) {
            if (part === '[' || part === '{') {
                if (++depth > 10) throw new RelayError(400, 'The request record is nested too deeply.');
            } else if (part === ']' || part === '}') depth--;
        }
        body = JSON.parse(raw);
    } catch (error) {
        if (error instanceof RelayError) throw error;
        throw new RelayError(400, 'The request record could not be decoded.');
    } finally { clearTimeout(deadline); reader?.releaseLock(); }
    if (!body || typeof body !== 'object' || Array.isArray(body)
        || Object.keys(body).length !== fields.length || fields.some(name => !Object.hasOwn(body, name))) {
        throw new RelayError(400, 'Unexpected request fields.');
    }
    return { body: body as Record<string, unknown>, raw };
}

export async function throttle(action: string, id: string, limit: number, seconds: number) {
    const key = process.env.EUPHORIA_RATE_KEY;
    if (!key || !secretFormat.test(key)) throw new RelayError(503, 'The shared relay is temporarily unavailable.');
    const bucket = createHmac('sha256', Buffer.from(key, 'hex')).update(action + '\0' + id).digest('hex');
    const { rowCount } = await database().query(`INSERT INTO relay_limits (bucket, count, expires_at)
        VALUES ($1, 1, clock_timestamp() + $3 * interval '1 second')
        ON CONFLICT (bucket) DO UPDATE SET count = CASE WHEN relay_limits.expires_at <= clock_timestamp()
            THEN 1 ELSE relay_limits.count + 1 END,
        expires_at = CASE WHEN relay_limits.expires_at <= clock_timestamp() THEN EXCLUDED.expires_at ELSE relay_limits.expires_at END
        WHERE relay_limits.expires_at <= clock_timestamp() OR relay_limits.count < $2 RETURNING 1`, [bucket, limit, seconds]);
    if (!rowCount) throw new RelayError(429, 'Too many requests. Try again later.');
}

const routes = { leaderboard: [], 'player-profile': [], register: ['name'], recover: ['id', 'credential'], logout: [],
    'start-run': [], 'submit-score': ['token', 'moves'] } as const;

export async function relay(event: Event, action: string) {
    if (activeRequests >= 64) return Response.json({ error: 'The relay is busy. Try again shortly.' }, { status: 503, headers });
    activeRequests++;
    try {
        const receipt = Date.now();
        if (!Object.hasOwn(routes, action)) throw new RelayError(404, 'Unknown relay route.');
        const key = action as keyof typeof routes;
        const read = key === 'leaderboard' || key === 'player-profile';
        if (event.request.method !== (read ? 'GET' : 'POST')) throw new RelayError(405, 'Use the route’s supported request method.');
        const cookie = policy(event, !read);
        const token = event.cookies.get(cookieName);
        if (read) {
            const board = await pilotBoard(token, key === 'leaderboard');
            return Response.json(key === 'leaderboard' ? board : { player: board.player }, { headers });
        }
        const { body, raw } = await readJson(event.request, [...routes[key]]);
        if (key === 'logout') {
            await logout(token);
            event.cookies.delete(cookieName, cookie);
            return Response.json({ ok: true }, { headers });
        }
        const ip = event.getClientAddress();
        if (key === 'register') {
            await throttle('register-ip', ip, 20, 3600);
            const result = await register(body.name, token);
            event.cookies.set(cookieName, result.session, { ...cookie, maxAge: sessionSeconds });
            return Response.json({ player: newPilot(result.id, result.name), credential: result.credential }, { status: 201, headers });
        }
        if (key === 'recover') {
            await throttle('recover-ip', ip, 12, 900);
            await throttle('recover-id', trimLegacy(body.id).slice(0, 64), 8, 900);
            const result = await recover(body.id, body.credential, token);
            event.cookies.set(cookieName, result.session, { ...cookie, maxAge: sessionSeconds });
            const { player } = await pilotBoard(result.session, false);
            return Response.json({ player }, { headers });
        }
        const pilot = await identity(token);
        if (!pilot) throw new RelayError(401, 'Pilot authentication is required for ranked flight.');
        if (key === 'start-run') {
            await throttle('start-ip', ip, 120, 300);
            await throttle('start', pilot.id, 10, 60);
            return Response.json(await issueRun(pilot.id, token), { headers });
        }
        await throttle('submit-ip', ip, 180, 300);
        await throttle('submit', pilot.id, 16, 60);
        return Response.json(await submitRun(pilot.id, token, body.token, body.moves, raw, receipt), { headers });
    } catch (error) {
        if (error instanceof RelayError) return Response.json({ error: error.message }, { status: error.status, headers });
        console.error('Last Signal relay operation failed.');
        return Response.json({ error: 'The shared relay is temporarily unavailable.' }, { status: 503, headers });
    } finally { activeRequests--; }
}
