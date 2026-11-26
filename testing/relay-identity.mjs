import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import pg from 'pg';
import { serveBuild } from './fixtures.mjs';

const url = new URL(process.env.DATABASE_URL ?? 'about:blank');
assert.equal(process.env.EUPHORIA_TEST_DATABASE, '1', 'Explicitly select a dedicated test database.');
assert(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
process.env.EUPHORIA_ALLOW_LOCAL = '1';
process.env.EUPHORIA_RATE_KEY = randomBytes(32).toString('hex');
const pool = new pg.Pool({ connectionString: url.href });
const app = await serveBuild('');
const origin = new URL(app.url).origin;
const namespace = randomBytes(5).toString('hex');
let count = 0;
const recoveryMs = [];

async function call(action, body, status, { cookie, from = origin, fetchSite, raw } = {}) {
    const started = performance.now();
    const headers = { Origin: from };
    if (cookie) headers.Cookie = cookie;
    if (fetchSite) headers['Sec-Fetch-Site'] = fetchSite;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(new URL('api/last-signal/' + action, app.url), { headers,
        ...(body === undefined ? {} : { method: 'POST', body: raw ?? JSON.stringify(body) }) });
    const data = await response.json();
    if (action === 'recover' && response.ok) recoveryMs.push(Number((performance.now() - started).toFixed(2)));
    if (status !== undefined) assert.equal(response.status, status, action);
    if (!response.ok) assert(Object.keys(data).length === 1 && typeof data.error === 'string', 'Unexpected relay error fields');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const setCookie = response.headers.get('set-cookie') ?? '';
    count++;
    return { data, setCookie, status: response.status, cookie: setCookie.split(';')[0] };
}

try {
    const registered = await call('register', { name: ` Pilot_${namespace} ` }, 201);
    assert.deepEqual(Object.keys(registered.data).sort(), ['credential', 'player']);
    const { id, name } = registered.data.player;
    const credential = registered.data.credential;
    assert.equal(name, `Pilot_${namespace}`);
    assert.match(id, /^LS-[a-f0-9]{16}$/);
    assert.match(credential, /^[a-f0-9]{64}$/);
    assert.match(registered.setCookie, /HttpOnly/i);
    assert.match(registered.setCookie, /SameSite=Strict/i);
    assert.match(registered.setCookie, /Path=\//);
    assert.deepEqual((await call('player-profile', undefined, 200)).data, { player: null });
    assert.equal((await call('player-profile', undefined, 200, registered)).data.player.id, id);
    await call('register', { name: name.toUpperCase() }, 409);
    const parallelName = 'Parallel_' + namespace;
    const race = await Promise.all([call('register', {name:parallelName}),call('register', {name:parallelName.toUpperCase()})]);
    assert.deepEqual(race.map(item=>item.status).sort(),[201,409]);
    const other = race.find(item => item.status === 201);
    const otherBoard = await call('leaderboard', undefined, 200, other);
    assert.equal(otherBoard.data.player.id, other.data.player.id);
    assert(!JSON.stringify(otherBoard.data).includes(id), 'Leaderboard exposed a different pilot ID');
    const forged = await call('player-profile', undefined, 200, { cookie: "euphoria_last_signal=Pilot'sCookie" });
    assert.deepEqual(forged.data, {player:null});
    await call('register', { name: "Rogue'Name" }, 400);
    await call('register', { name: 'x' }, 400);
    await call('register', { name: 'PilotNew' }, 403, { from: 'https://cross-origin.invalid' });
    await call('register', { name: 'PilotNew' }, 403, { fetchSite: 'same-site' });
    await call('register', { name: 'PilotNew', admin: true }, 400);
    await call('register', { name: 'PilotNew' }, 400, { raw: '{' });
    await call('register', { name: 'PilotNew' }, 400, { raw: '{"name":'+ '['.repeat(12)+'0'+']'.repeat(12)+'}' });
    await call('register', { name: 'PilotNew' }, 413, { raw: JSON.stringify({name:'x'.repeat(200000)}) });
    await call('register', undefined, 405);
    await call('register', { name: 'PilotNew' }, 403, { from: '' });

    const unknown = await call('recover', { id: 'LS-ffffffffffffffff', credential }, 401);
    const rejected = await call('recover', { id, credential: '0'.repeat(64) }, 401);
    assert.deepEqual(unknown.data, rejected.data);
    assert.equal(unknown.setCookie + rejected.setCookie, '');
    const recovered = await call('recover', { id, credential }, 200, registered);
    assert.notEqual(recovered.cookie, registered.cookie);
    assert.deepEqual(Object.keys(recovered.data), ['player']);
    assert.equal((await call('player-profile', undefined, 200, registered)).data.player, null);
    assert.equal((await call('player-profile', undefined, 200, recovered)).data.player.id, id);
    await call('logout', {}, 200, recovered);
    assert.equal((await call('player-profile', undefined, 200, recovered)).data.player, null);
    for (let i = 0; i < 8; i++) await pool.query(`INSERT INTO pilot_sessions (digest,pilot_id,expires_at)
        VALUES ($1,$2,now() + interval '1 day')`,[randomBytes(32).toString('hex'),id]);
    await call('recover', { id, credential }, 200);
    const sessions = await pool.query('SELECT count(*)::int AS qty FROM pilot_sessions WHERE pilot_id=$1',[id]);
    assert.equal(sessions.rows[0].qty,8);

    const legacyId = 'LS-' + randomBytes(8).toString('hex');
    // PHP password_hash() oracle for the synthetic byte pattern below.
    const legacyHash = '$2y$10$golxfnR.8cuY/J0NehxJWe6go5ewT51kRc/HiIT9sDwMSokEZJasa';
    await pool.query('INSERT INTO players (id, display_name, recovery_hash) VALUES ($1,$2,$3)', [legacyId, 'Old_' + namespace, legacyHash]);
    const legacy = await call('recover', { id: legacyId, credential: 'ab'.repeat(32) }, 200);
    assert.equal(legacy.data.player.id, legacyId);
    const record = await pool.query('SELECT recovery_hash FROM players WHERE id = $1', [legacyId]);
    assert.match(record.rows[0].recovery_hash, /^scrypt-v1\$/);
    await call('recover', { id: legacyId, credential: 'ab'.repeat(32) }, 200);
    for (let attempt = 0; attempt < 6; attempt++) await call('recover', { id: 'x', credential: 'x' }, 401);
    await call('recover', { id: 'x', credential: 'x' }, 429);
    const stored = await pool.query('SELECT recovery_hash FROM players WHERE id = $1', [id]);
    assert.notEqual(stored.rows[0].recovery_hash, credential);
    const sensitive = [credential, registered.cookie.split('=')[1], recovered.cookie.split('=')[1],
        stored.rows[0].recovery_hash, record.rows[0].recovery_hash, legacyHash, process.env.EUPHORIA_RATE_KEY];
    for (const value of sensitive) {
        assert(!app.output.includes(value), 'Identity logs contained a sensitive fixture value');
        assert(![unknown.data,rejected.data,recovered.data,otherBoard.data].some(data => JSON.stringify(data).includes(value)),
            'An identity response contained a sensitive fixture value');
    }
    await writeFile((process.env.EUPHORIA_AUDIT_EVIDENCE ?? 'testing/evidence/phase-2') + '/recovery-latency.json', JSON.stringify({ successfulRecoveryMs: recoveryMs },null,2)+'\n');
    console.log(`${count} HTTP checks passed, plus stored hash, legacy rehash, rate, and active-session checks.`);
} finally {
    await app.close();
    await pool.end();
}

process.env.EUPHORIA_ORIGIN = 'https://relay.fixture.test';
process.env.ORIGIN = process.env.EUPHORIA_ORIGIN;
process.env.EUPHORIA_ALLOW_LOCAL = '0';
const httpsPolicy = await serveBuild('', { EUPHORIA_RATE_KEY: randomBytes(32).toString('hex') });
try {
    const response = await fetch(new URL('api/last-signal/register',httpsPolicy.url), { method:'POST',
        headers:{ Origin:process.env.EUPHORIA_ORIGIN,'Content-Type':'application/json' },
        body:JSON.stringify({ name:`Secure_${namespace}` }) });
    assert.equal(response.status,201);
    assert.match(response.headers.get('set-cookie'), /(?:^|;\s*)Secure(?:;|$)/i);
    const wrongMedia = await fetch(new URL('api/last-signal/register',httpsPolicy.url), { method:'POST',
        headers:{ Origin:process.env.EUPHORIA_ORIGIN,'Content-Type':'text/plain' },body:'{}' });
    assert.equal(wrongMedia.status,415);
    assert.equal(wrongMedia.headers.get('cache-control'),'no-store');
    assert.deepEqual(await wrongMedia.json(), { error:'Use JSON for this request.' });
    const recoveryEndpoint = new URL('api/last-signal/recover', httpsPolicy.url);
    const rejectedRecovery = id => fetch(recoveryEndpoint, { method:'POST',
        headers:{ Origin:process.env.EUPHORIA_ORIGIN,'Content-Type':'application/json' },
        body:JSON.stringify({ id, credential:'malformed' }) });
    const limitedId = 'LS-' + randomBytes(8).toString('hex');
    for (let attempt = 0; attempt < 9; attempt++) {
        const attemptResponse = await rejectedRecovery(limitedId);
        assert.equal(attemptResponse.status, attempt < 8 ? 401 : 429);
        await attemptResponse.body.cancel();
    }
    const newId = await rejectedRecovery('LS-' + randomBytes(8).toString('hex'));
    assert.equal(newId.status,401);
    await newId.body.cancel();
    console.log('Recovery quota is enforced by pilot ID independently of the IP quota.');
    console.log('HTTPS configuration sets a host-only Secure cookie on the protected relay response.');
} finally { await httpsPolicy.close(); }

process.env.DATABASE_URL = 'postgresql://fixture:omitted@127.0.0.1:1/fixture';
const outage = await serveBuild('');
try {
    const response = await fetch(new URL('api/last-signal/leaderboard',outage.url));
    assert.equal(response.status,503);
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.deepEqual(await response.json(),{ error:'The shared relay is temporarily unavailable.' });
    assert.equal((await fetch(outage.url)).status,200);
    assert.equal((await fetch(new URL('last-signal.html',outage.url))).status,200);
    assert.match(outage.output, /Last Signal relay operation failed\./);
    assert(!outage.output.includes(process.env.DATABASE_URL), 'Failure logs contained the database URI');
    console.log('Isolated database-config failure yields a generic 503 while both public pages remain available.');
} finally { await outage.close(); }
