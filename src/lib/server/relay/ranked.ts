import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type pg from 'pg';
import { hz, modelVersion, rankedLimit, type Segment } from '../../game/model-v1.ts';
import { replay, traceLength } from '../../game/replay.ts';
import { publicRecord } from './board.ts';
import { database, RelayError, transaction } from './db.ts';
import { identity } from './identity.ts';
import { pilotIdFormat, secretFormat } from './recovery.ts';

type Claims = { run: string; pid: string; seed: number; issued: number; expires: number; v: number };
type RunRow = {
    pilot_id: string; seed: number; rules: number; issued_ms: string; expires_ms: string; submitted_ms: string | null;
    submission_digest: string | null; submission_personal_best: boolean | null;
};
const runFormat = /^[a-f0-9]{32}(?![\s\S])/;
const tokenFormat = /^[A-Za-z0-9_-]{1,450}\.[a-f0-9]{64}(?![\s\S])/;
const windowMs = 30 * 60 * 1000;
let simulations = 0;

function signingKey() {
    const key = process.env.EUPHORIA_RUN_KEY;
    if (!key || !secretFormat.test(key) || key === process.env.EUPHORIA_RATE_KEY) {
        throw new RelayError(503, 'Ranked flights are temporarily unavailable.');
    }
    return Buffer.from(key, 'hex');
}

function signature(encoded: string, key: Buffer) {
    return createHmac('sha256', key).update('euphoria:ranked:v1\0' + encoded, 'ascii').digest();
}

function decode(token: unknown, key: Buffer): Claims {
    if (typeof token !== 'string' || !tokenFormat.test(token)) throw new RelayError(400, 'Malformed ranked run token.');
    const [encoded, sig] = token.split('.');
    if (!timingSafeEqual(signature(encoded, key), Buffer.from(sig, 'hex'))) throw new RelayError(403, 'Invalid ranked run token.');
    let claim: Claims;
    try { claim = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')); }
    catch { throw new RelayError(403, 'Invalid ranked run token.'); }
    if (!claim || Object.keys(claim).length !== 6 || typeof claim.run !== 'string' || !runFormat.test(claim.run)
        || typeof claim.pid !== 'string' || !pilotIdFormat.test(claim.pid)
        || !Number.isSafeInteger(claim.seed) || claim.seed < 1 || claim.seed > 2147483646
        || !Number.isSafeInteger(claim.issued) || !Number.isSafeInteger(claim.expires)
        || claim.expires - claim.issued !== windowMs) throw new RelayError(403, 'Invalid ranked run token.');
    if (claim.v !== modelVersion) throw new RelayError(409, 'This flight belongs to a different rules version.');
    return claim;
}

export async function issueRun(pilot: string, session: string | undefined) {
    const key = signingKey();
    if (process.env.EUPHORIA_RANKED !== '1') throw new RelayError(503, 'Ranked flights are temporarily unavailable.');
    const issued = Date.now();
    const claims: Claims = { pid: pilot, run: randomBytes(16).toString('hex'), seed: randomInt(1, 2147483647),
        issued, expires: issued + windowMs, v: modelVersion };
    await transaction(async client => {
        if ((await identity(session, client))?.id !== pilot) throw new RelayError(401, 'Pilot authentication has expired.');
        await client.query('SELECT pg_advisory_xact_lock(70567103)');
        const { rows: [capacity] } = await client.query<{ full: boolean }>(`SELECT count(*) >= 20000 AS full
            FROM ranked_runs WHERE expires_ms > $1`, [issued]);
        if (capacity.full) throw new RelayError(503, 'The flight relay is busy.');
        await client.query('INSERT INTO ranked_runs (id,pilot_id,seed,rules,issued_ms,expires_ms) VALUES ($1,$2,$3,$4,$5,$6)',
            [claims.run, pilot, claims.seed, claims.v, claims.issued, claims.expires]);
    });
    const encoded = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
    return { seed: claims.seed, version: claims.v, token: `${encoded}.${signature(encoded, key).toString('hex')}` };
}

function verifyRow(row: RunRow | undefined, claims: Claims, receipt: number) {
    if (!row || row.pilot_id !== claims.pid || Number(row.expires_ms) <= receipt) throw new RelayError(410, 'The ranked flight expired.');
    if (row.seed !== claims.seed || row.rules !== claims.v || Number(row.issued_ms) !== claims.issued
        || Number(row.expires_ms) !== claims.expires) throw new RelayError(403, 'Invalid ranked run token.');
    return row;
}

async function runById(client: pg.Pool | pg.PoolClient, id: string, lock = false) {
    const { rows: [row] } = await client.query<RunRow>(`SELECT pilot_id, seed, rules, issued_ms, expires_ms, submitted_ms,
        submission_digest, submission_personal_best FROM ranked_runs WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [id]);
    return row;
}

async function acceptedReceipt(client: pg.PoolClient, row: RunRow, claims: Claims, digest: Buffer) {
    if (row.submission_digest === null || row.submission_personal_best === null
        || !timingSafeEqual(Buffer.from(row.submission_digest, 'hex'), digest)) {
        throw new RelayError(409, 'This ranked flight was already submitted.');
    }
    const { rows: [record] } = await client.query<{ score: number; ticks: number; achieved_ms: string }>(
        'SELECT score, ticks, achieved_ms FROM flight_records WHERE run_id = $1 AND pilot_id = $2', [claims.run, claims.pid]);
    if (!record) throw new Error('Ranked receipt is missing its flight record.');
    return { ...publicRecord(record), personalBest: row.submission_personal_best };
}

export async function submitRun(pilot: string, session: string | undefined, token: unknown, moves: unknown, raw: string, receipt: number) {
    const key = signingKey();
    const claims = decode(token, key);
    if (claims.pid !== pilot) throw new RelayError(403, 'This flight belongs to a different pilot.');
    const ticks = traceLength(moves);
    // Match PHP's integer-only wire contract even when JSON.parse would coerce a decimal or exponent.
    const numbers = raw.matchAll(/("(?:[^"\\]|\\.)*")|(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/gs);
    if (ticks === null) throw new RelayError(400, 'Invalid steering segment.');
    for (const match of numbers) {
        if (match[2] && /[.eE]/.test(match[2])) throw new RelayError(400, 'Invalid steering segment.');
    }
    if (ticks > rankedLimit) throw new RelayError(422, 'Ranked verification window exceeded.');
    const digest = createHmac('sha256', key).update('euphoria:ranked-receipt:v1\0' + claims.run + '\0')
        .update(JSON.stringify(moves)).digest();
    const initial = verifyRow(await runById(database(), claims.run), claims, receipt);
    const needsReplay = initial.submitted_ms === null;
    if (needsReplay && simulations >= 4) throw new RelayError(503, 'The flight relay is busy.');
    if (needsReplay) simulations++;
    try {
        const elapsedValid = ticks >= 90 && ticks * 1000 <= (receipt - claims.issued + 250) * hz;
        const record = needsReplay && elapsedValid ? replay(claims.seed, moves as Segment[]) : null;
        const outcome = await transaction(async client => {
            if ((await identity(session, client))?.id !== pilot) throw new RelayError(401, 'Pilot authentication has expired.');
            const locked = verifyRow(await runById(client, claims.run, true), claims, receipt);
            if (locked.submitted_ms !== null) return acceptedReceipt(client, locked, claims, digest);
            if (!record) {
                await client.query('UPDATE ranked_runs SET submitted_ms = $2 WHERE id = $1', [claims.run, receipt]);
                return null;
            }
            await client.query('SELECT 1 FROM players WHERE id = $1 FOR UPDATE', [pilot]);
            const { rows: [inserted] } = await client.query<{ id: string }>(`INSERT INTO flight_records
                (pilot_id, run_id, score, ticks, energy, hull, wave, achieved_ms) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
                [pilot, claims.run, record.score, record.ticks, record.energy, record.hull, record.wave, receipt]);
            const { rowCount } = await client.query(`INSERT INTO pilot_best (pilot_id, record_id, score, ticks, achieved_ms)
                VALUES ($1,$2,$3,$4,$5) ON CONFLICT (pilot_id) DO UPDATE SET record_id = excluded.record_id,
                score = excluded.score, ticks = excluded.ticks, achieved_ms = excluded.achieved_ms
                WHERE excluded.score > pilot_best.score OR (excluded.score = pilot_best.score AND excluded.ticks > pilot_best.ticks)
                OR (excluded.score = pilot_best.score AND excluded.ticks = pilot_best.ticks AND excluded.achieved_ms < pilot_best.achieved_ms)`,
                [pilot, inserted.id, record.score, record.ticks, receipt]);
            const personalBest = Boolean(rowCount);
            await client.query(`UPDATE ranked_runs SET submitted_ms = $2, submission_digest = $3,
                submission_personal_best = $4 WHERE id = $1`, [claims.run, receipt, digest.toString('hex'), personalBest]);
            return { ...publicRecord({ ...record, achieved_ms: receipt }), personalBest };
        });
        if (!outcome) throw new RelayError(422, elapsedValid ? 'The steering record continues after a terminal collision.'
            : 'Flight duration did not match the recorded steering.');
        return outcome;
    } finally { if (needsReplay) simulations--; }
}
