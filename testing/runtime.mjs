import assert from 'node:assert/strict';
import { postgresUrl, poolSize } from '../src/lib/server/relay/connection.ts';
import { serveBuild } from './fixtures.mjs';

assert.equal(postgresUrl('postgres://127.0.0.1/test'), 'postgres://127.0.0.1/test');
assert.equal(postgresUrl('postgresql://db.example.invalid/test?sslmode=verify-full'),
    'postgresql://db.example.invalid/test?sslmode=verify-full');
for (const uri of ['postgres://db.example.invalid/test', 'postgres://db.example.invalid/test?sslmode=require',
    'postgres://db.example.invalid/test?sslmode=verify-full&ssl=0',
    'postgres://127.0.0.1/test?host=db.example.invalid']) assert.throws(() => postgresUrl(uri));
assert.equal(poolSize(undefined), 8);
assert.equal(poolSize('12'), 12);
assert.throws(() => poolSize('21'));

const base = process.env.EUPHORIA_BASE ?? '';
async function check({ url }, route, code, status) {
    const response = await fetch(new URL(route, url), { redirect: 'manual' });
    assert.equal(response.status, code, route);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(await response.json(), { status });
}

const offline = await serveBuild(base, { DATABASE_URL: undefined, EUPHORIA_ORIGIN: undefined, ORIGIN: undefined });
try {
    await check(offline, 'api/health', 200, 'ok');
    await check(offline, 'api/ready', 503, 'unavailable');
    for (const route of ['', 'last-signal.html']) assert.equal((await fetch(new URL(route, offline.url))).status, 200);
    const home = await (await fetch(offline.url)).text();
    assert(!home.includes('rel="canonical"'));
    const stylesheet = home.match(/href="([^"]*\/_app\/immutable\/[^"\s]+\.css)"/);
    assert(stylesheet, 'Expected a fingerprinted stylesheet');
    const css = await fetch(new URL(stylesheet[1], offline.url));
    assert.equal(css.status, 200);
    assert.match(css.headers.get('cache-control') ?? '', /\bimmutable\b/);
    const emblem = await fetch(new URL('assets/images/logo-main-reference.png', offline.url));
    assert.equal(emblem.status, 200);
    assert.doesNotMatch(emblem.headers.get('cache-control') ?? '', /\bimmutable\b/);
    const board = await fetch(new URL('api/last-signal/leaderboard', offline.url));
    assert.equal(board.status, 503);
    assert(!board.headers.has('strict-transport-security'));
} finally { await offline.close(); }

if (process.env.EUPHORIA_TEST_DATABASE === '1') {
    const db = new URL(process.env.DATABASE_URL ?? 'about:blank');
    assert(['127.0.0.1', 'localhost', '[::1]'].includes(db.hostname));
    const configured = await serveBuild(base, {
        ORIGIN: 'https://app.fixture.test', EUPHORIA_ORIGIN: 'https://app.fixture.test'
    });
    try {
        await check(configured, 'api/ready', 200, 'ready');
        await check(configured, 'api/health', 200, 'ok');
        const response = await fetch(new URL('api/health', configured.url));
        assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000');
        const publicPage = await (await fetch(configured.url)).text();
        assert(publicPage.includes(`rel="canonical" href="https://app.fixture.test${base}/"`));
        assert(publicPage.includes(`property="og:image" content="https://app.fixture.test${base}/assets/images/logo-main-reference.png"`));
    } finally { await configured.close(); }
}
console.log(`Runtime ${base || '/'}: TLS policy, pool configuration, offline pages, health probes, cache policy and public metadata passed.`);
