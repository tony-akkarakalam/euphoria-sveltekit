import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { writeFile } from 'node:fs/promises';
import pg from 'pg';
import { replay } from '../src/lib/game/replay.ts';
import { serveBuild } from './fixtures.mjs';

const url = new URL(process.env.DATABASE_URL ?? 'about:blank');
assert.equal(process.env.EUPHORIA_TEST_DATABASE, '1', 'Explicitly select a dedicated test database.');
assert(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
const key = randomBytes(32);
process.env.EUPHORIA_RUN_KEY = key.toString('hex');
process.env.EUPHORIA_RATE_KEY = randomBytes(32).toString('hex');
process.env.EUPHORIA_ALLOW_LOCAL = process.env.EUPHORIA_RANKED = '1';
const pool = new pg.Pool({ connectionString: url.href });
const app = await serveBuild('');
let peer;
const samples = {};
let count = 0;

async function call(action, body, status, cookie, raw, legacy = false, target = app) {
    const started = performance.now();
    const path = legacy ? 'api/index.php?action=' : 'api/last-signal/';
    const endpoint = new URL(path + action, target.url);
    const response = await fetch(endpoint, {
        headers: { Origin: endpoint.origin, ...(cookie && {Cookie:cookie}), ...(body && {'Content-Type':'application/json'}) },
        ...(body && {method:'POST',body:raw ?? JSON.stringify(body)})
    });
    const data = await response.json();
    const ms = Math.round((performance.now() - started) * 100) / 100;
    if (status !== undefined) assert.equal(response.status, status, action);
    if (!response.ok) assert(Object.keys(data).length === 1 && typeof data.error === 'string', 'Unexpected relay error fields');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    (samples[action] ??= []).push({ status: response.status, ms });
    count++;
    return { data, status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0] };
}

function signed(claims) {
    const encoded = Buffer.from(JSON.stringify(claims)).toString('base64url');
    return `${encoded}.${createHmac('sha256', key).update('euphoria:ranked:v1\0' + encoded).digest('hex')}`;
}

async function seeded(pilot, age, seed = 1) {
    const issued = Date.now() - age;
    const claims = { run: randomBytes(16).toString('hex'), pid: pilot, seed, issued, expires: issued + 1800000, v: 1 };
    await pool.query('INSERT INTO ranked_runs (id,pilot_id,seed,rules,issued_ms,expires_ms) VALUES ($1,$2,$3,1,$4,$5)',
        [claims.run,pilot,seed,issued,claims.expires]);
    return claims;
}

try {
    peer = await serveBuild('');
    await call('start-run', {}, 401);
    const suffix = randomBytes(4).toString('hex');
    const first = await call('register', {name:'Ranked_' + suffix}, 201);
    const other = await call('register', {name:'Observer_' + suffix}, 201);
    const id = first.data.player.id;
    const { cookie } = first;
    const { data: issued } = await call('start-run', {}, 200, cookie, undefined, true);
    assert.equal(issued.version, 1);
    const claims = JSON.parse(Buffer.from(issued.token.split('.')[0], 'base64url'));
    const moves = [[100,0]];
    const valid = {token:issued.token,moves};
    await call('submit-score', valid, 401);
    await call('submit-score', valid, 403, other.cookie);
    await call('submit-score', {...valid, score:2000}, 400, cookie);
    await call('submit-score', {...valid, token:issued.token.slice(0,-1) + (issued.token.endsWith('0') ? '1' : '0')}, 403, cookie);
    await call('submit-score', {...valid, token:signed({...claims, seed:claims.seed % 2147483646 + 1})}, 403, cookie);
    await call('submit-score', {...valid, token:signed({...claims,v:2})}, 409, cookie);
    await call('submit-score', {...valid, moves:[[50,0],[50,0]]}, 400, cookie);
    await call('submit-score', valid, 400, cookie, JSON.stringify(valid).replace('[[100,0]]','[[1e2,0]]'));
    await call('submit-score', {...valid, moves:[[18000,0],[1,1]]}, 422, cookie);
    await call('submit-score', {...valid, token:signed(await seeded(id, 1800100))}, 410, cookie);
    await call('submit-score', {...valid, token:signed({...claims, run:randomBytes(16).toString('hex')})}, 410, cookie);
    const otherId = other.data.player.id;
    const elapsed = { ...valid, token:signed(await seeded(otherId, 500)), moves:[[1,0]] };
    await call('submit-score', elapsed, 422, other.cookie);
    await call('submit-score', elapsed, 409, other.cookie);
    const terminal = { ...valid, token:signed(await seeded(otherId, 601000)), moves:[[18000,0]] };
    assert.equal(replay(1, terminal.moves), null);
    await call('submit-score', terminal, 422, other.cookie);
    await call('submit-score', terminal, 409, other.cookie);
    await new Promise(resolve => setTimeout(resolve, Math.max(0, claims.issued + 3450 - Date.now())));
    const concurrent = await Promise.all([app, peer].map(target => call('submit-score', valid, 200, cookie, undefined, false, target)));
    const [winner, retry] = concurrent.map(item => item.data);
    assert.deepEqual(retry, winner);
    assert.equal(winner.score, replay(issued.seed, moves).score);
    assert.deepEqual(Object.keys(winner).sort(), ['date', 'personalBest', 'score', 'seconds']);
    const recorded = await pool.query('SELECT count(*)::int AS count FROM flight_records WHERE run_id = $1', [claims.run]);
    assert.equal(recorded.rows[0].count, 1);
    const repeat = await call('submit-score', valid, 200, cookie, JSON.stringify(valid, null, 2), true, peer);
    assert.deepEqual(repeat.data, winner);
    await call('submit-score', {...valid, moves:[[100,1]]}, 409, cookie);
    await call('submit-score', {...valid, token:issued.token.slice(0,-1) + (issued.token.endsWith('0') ? '1' : '0')}, 403, cookie);
    await call('submit-score', valid, 403, other.cookie);
    await call('submit-score', valid, 401);
    const { data: board } = await call('leaderboard', undefined, 200, cookie, undefined, false, peer);
    assert.equal(board.player.best.score, replay(issued.seed, moves).score);
    assert.equal(board.player.recent.length, 1);
    assert.equal(board.ranking.filter(entry => entry.you).length, 1);

    const crossOrigin = await fetch(new URL('api/last-signal/submit-score',app.url), { method:'POST', body:JSON.stringify(valid),
        headers:{ Origin:'https://cross-origin.invalid', Cookie:cookie, 'Content-Type':'application/json' } });
    assert.equal(crossOrigin.status,403);
    assert.equal(crossOrigin.headers.get('cache-control'),'no-store');
    assert.deepEqual(await crossOrigin.json(), {error:'Different origins cannot access the relay.'});

    const lost = await seeded(otherId, 6000);
    const original = { token: signed(lost), moves };
    const endpoint = new URL('api/last-signal/submit-score', app.url);
    const dropped = await fetch(endpoint, { method:'POST', body:JSON.stringify(original),
        headers:{ Origin:endpoint.origin, Cookie:other.cookie, 'Content-Type':'application/json' } });
    assert.equal(dropped.status,200);
    await dropped.body.cancel();
    const restored = await call('submit-score', original, 200, other.cookie, undefined, false, peer);
    const loggedScore = replay(lost.seed, moves).score;
    const { rows: [saved] } = await pool.query('SELECT achieved_ms FROM flight_records WHERE run_id = $1', [lost.run]);
    assert.deepEqual(restored.data, { score:loggedScore, seconds:3,
        date:new Date(Number(saved.achieved_ms)).toISOString().slice(0,10), personalBest:true });
    const higher = { token:signed(await seeded(otherId, 12000)), moves:[[200,0]] };
    const improved = await call('submit-score', higher, 200, other.cookie);
    assert(improved.data.score > loggedScore && improved.data.personalBest);
    assert.deepEqual((await call('submit-score', original, 200, other.cookie)).data, restored.data);
    const lower = { token:signed(await seeded(otherId, 6000)), moves:[[90,0]] };
    const lowerResult = await call('submit-score', lower, 200, other.cookie);
    assert.equal(lowerResult.data.personalBest, false);
    assert.deepEqual((await call('submit-score', lower, 200, other.cookie, undefined, false, peer)).data, lowerResult.data);
    assert.equal((await pool.query('SELECT count(*)::int AS count FROM flight_records WHERE run_id = $1',[lost.run])).rows[0].count,1);

    const expired = await seeded(id, 1801000);
    const moveDigest = createHmac('sha256', key).update('euphoria:ranked-receipt:v1\0' + expired.run + '\0')
        .update(JSON.stringify(moves)).digest('hex');
    await pool.query(`UPDATE ranked_runs SET submitted_ms=$2, submission_digest=$3, submission_personal_best=false WHERE id=$1`,
        [expired.run,expired.issued+4500,moveDigest]);
    const result = replay(expired.seed, moves);
    await pool.query(`INSERT INTO flight_records (pilot_id, run_id, score, ticks, energy, hull, wave, achieved_ms)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,[id,expired.run,result.score,result.ticks,result.energy,result.hull,result.wave,expired.issued+4500]);
    await call('submit-score', {token:signed(expired),moves}, 410, cookie);
    const historical = await seeded(id, 6000);
    await pool.query(`UPDATE ranked_runs SET submitted_ms=$2 WHERE id=$1`, [historical.run,historical.issued+4500]);
    await pool.query(`INSERT INTO flight_records (pilot_id, run_id, score, ticks, energy, hull, wave, achieved_ms)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,[id,historical.run,result.score,result.ticks,result.energy,result.hull,result.wave,historical.issued+4500]);
    await call('submit-score', {token:signed(historical),moves}, 409, cookie);
    await call('logout', {}, 200, cookie);
    await call('submit-score', valid, 401, cookie, undefined, false, peer);

    const fast = { token:signed(await seeded(otherId, 500)), moves:[[100,0]] };
    assert.match((await call('submit-score', fast, 422, other.cookie)).data.error, /Flight duration/);
    await call('submit-score', fast, 409, other.cookie);
    for (let i = 0; i < 10; i++) await call('start-run', {}, 200, other.cookie);
    await call('start-run', {}, 429, other.cookie, undefined, false, peer);
    await call('submit-score', original, 200, other.cookie);
    await call('submit-score', original, 200, other.cookie);
    await call('submit-score', original, 429, other.cookie, undefined, false, peer);
    for (let i = 0; i < 20; i++) await call('leaderboard', undefined, 200);
    for (const value of [key.toString('hex'),process.env.EUPHORIA_RATE_KEY,first.data.credential,cookie.split('=')[1],issued.token,original.token]) {
        assert(![app.output,peer.output].some(output => output.includes(value)), 'Ranked logs contained a sensitive fixture value');
        assert(![winner,restored.data,board].some(data => JSON.stringify(data).includes(value)), 'Ranked response contained a sensitive fixture value');
    }
    await writeFile((process.env.EUPHORIA_AUDIT_EVIDENCE ?? 'testing/evidence/phase-2') + '/ranked-latency.json', JSON.stringify(samples,null,2)+'\n');
    console.log(`${count} ranked and board HTTP checks passed, plus independent score and atomic one-record assertions.`);
    console.log('Two production processes shared session lookup, ranked submission, board state and issuance quotas.');
    console.log('Lost response, repeat receipt, immutable personal best, expiry, conflicts and sensitive-value exclusions passed.');
} finally { await Promise.all([app.close(), peer?.close(), pool.end()]); }
