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
    if (status !== undefined) assert.equal(response.status, status, `${action}: ${data.error ?? ''}`);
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
    const elapsed = { ...valid, token:signed(await seeded(id, 500)), moves:[[1,0]] };
    await call('submit-score', elapsed, 422, cookie);
    await call('submit-score', elapsed, 409, cookie);
    const terminal = { ...valid, token:signed(await seeded(id, 601000)), moves:[[18000,0]] };
    assert.equal(replay(1, terminal.moves), null);
    await call('submit-score', terminal, 422, cookie);
    await call('submit-score', terminal, 409, cookie);
    await new Promise(resolve => setTimeout(resolve, Math.max(0, claims.issued + 3450 - Date.now())));
    const concurrent = await Promise.all([app, peer].map(target => call('submit-score', valid, undefined, cookie, undefined, false, target)));
    assert.deepEqual(concurrent.map(item => item.status).sort(), [200,409]);
    assert.equal(concurrent.find(item => item.status === 200).data.score, replay(issued.seed, moves).score);
    const persisted = await pool.query('SELECT count(*)::int AS count FROM flight_records WHERE run_id = $1', [claims.run]);
    assert.equal(persisted.rows[0].count, 1);
    const { data: board } = await call('leaderboard', undefined, 200, cookie, undefined, false, peer);
    assert.equal(board.player.best.score, replay(issued.seed, moves).score);
    assert.equal(board.player.recent.length, 1);
    assert.equal(board.ranking.filter(entry => entry.you).length, 1);
    const fast = { token:signed(await seeded(other.data.player.id, 500)), moves:[[100,0]] };
    assert.match((await call('submit-score', fast, 422, other.cookie)).data.error, /Flight duration/);
    await call('submit-score', fast, 409, other.cookie);
    for (let i = 0; i < 10; i++) await call('start-run', {}, 200, other.cookie);
    await call('start-run', {}, 429, other.cookie, undefined, false, peer);
    for (let i = 0; i < 20; i++) await call('leaderboard', undefined, 200);
    await writeFile((process.env.EUPHORIA_AUDIT_EVIDENCE ?? 'testing/evidence/phase-2') + '/ranked-latency.json', JSON.stringify(samples,null,2)+'\n');
    console.log(`${count} ranked and board HTTP checks passed, plus independent score and atomic one-record assertions.`);
    console.log('Two production processes shared session lookup, ranked submission, board state and issuance quotas.');
} finally { await Promise.all([app.close(), peer?.close(), pool.end()]); }
