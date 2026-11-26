import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import bcrypt from 'bcryptjs';
import { hashRecovery, verifyRecovery } from '../src/lib/server/relay/recovery.ts';

const credential = 'ab'.repeat(32);
const wrong = '01'.repeat(32);
const legacy10 = '$2y$10$golxfnR.8cuY/J0NehxJWe6go5ewT51kRc/HiIT9sDwMSokEZJasa';

test('well-formed failures retain a scrypt work baseline', async context => {
    const hashes = { unknown: undefined, native: await hashRecovery(credential),
        bcrypt4: await bcrypt.hash(credential, 4), bcrypt10: legacy10, bcrypt14: await bcrypt.hash(credential, 14) };
    const samples = {};
    for (let round = 0; round < 4; round++) {
        for (const [label, hash] of Object.entries(hashes)) {
            const start = performance.now();
            assert.equal(await verifyRecovery(wrong, hash), null);
            (samples[label] ??= []).push(Math.round(performance.now() - start));
        }
    }
    const median = values => {
        const sorted = [...values].sort((a, b) => a - b);
        return (sorted[1] + sorted[2]) / 2;
    };
    context.diagnostic(`Failed verification samples in ms: ${JSON.stringify(samples)}`);
    const baseline = Math.min(median(samples.unknown), median(samples.native));
    assert(median(samples.bcrypt4) >= baseline * 0.4, 'Low-cost bcrypt skipped the baseline work');
    assert(median(samples.bcrypt10) >= baseline * 0.4, 'Legacy PHP bcrypt skipped the baseline work');

    const verified = await verifyRecovery(credential, legacy10);
    assert.match(verified?.replacement ?? '', /^scrypt-v1\$/);
    assert.deepEqual(await verifyRecovery(credential, verified.replacement), {});
    assert.equal(await verifyRecovery(wrong, verified.replacement), null);
    assert.equal(await verifyRecovery(credential, 'unsupported'), null);
});

test('legacy and native work share the same concurrency budget', async () => {
    const work = [verifyRecovery(wrong, legacy10), verifyRecovery(wrong, undefined), verifyRecovery(wrong, legacy10)];
    try {
        await assert.rejects(verifyRecovery(wrong, undefined), { status: 503 });
    } finally {
        assert.deepEqual(await Promise.all(work), [null, null, null]);
    }
    assert.equal(await verifyRecovery(wrong, undefined), null);
});
