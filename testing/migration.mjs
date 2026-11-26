import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import pg from 'pg';
import { inspectSnapshot, importSnapshot } from '../scripts/legacy-snapshot.mjs';
import { pilotBoard } from '../src/lib/server/relay/board.ts';

const url = new URL(process.env.DATABASE_URL ?? 'about:blank');
assert.equal(process.env.EUPHORIA_TEST_DATABASE, '1', 'Use a dedicated empty test database.');
assert(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const input = { version:1, key:'0'.repeat(64), players:{}, sessions:{}, runs:{}, limits:{} };
const stamp = Date.UTC(2026,0,1);
const hash = '$2y$10$golxfnR.8cuY/J0NehxJWe6go5ewT51kRc/HiIT9sDwMSokEZJasa';
const idFor = i => 'LS-' + String(i).padStart(16,'0');
const low = { score:36, ticks:90, seconds:3, energy:0, hull:3, wave:1, achieved:stamp };
const rankOverrides = new Map([
    [12,{ score:136,energy:1 }], [10,{ score:38,ticks:95 }], [11,{ score:38,ticks:95,achieved:stamp+1 }], [8,{ ticks:92 }],
    [13,{ score:38,ticks:95,achieved:stamp+1 }]
]);
for (let i = 13; i >= 1; i--) {
    const best = { ...low, ...(rankOverrides.get(i) ?? {}) };
    input.players[idFor(i)] = { name:'Pilot_' + i, recovery:hash, best, recent:[best] };
}
input.players[idFor(2)].recent = [low, low];
input.players[idFor(3)].recent = [];
const owner = idFor(9);
const session = 'a'.repeat(64);
const digest = createHash('sha256').update(session).digest('hex');
input.sessions[digest] = { player: owner, until: Math.floor(Date.now()/1000)+3600 };
const text = JSON.stringify(input);
const snap = inspectSnapshot(text);
assert.equal(snap.counts.invalid,0);
assert.equal(snap.counts.duplicateRecent,1);
assert.equal(inspectSnapshot(text.replace('"version":1','"version":1,"version":1')).counts.invalid, 1);
assert(inspectSnapshot(text.replace('"score":136','"score":999000')).counts.invalid > 0);
const dupName = structuredClone(input);
dupName.players[idFor(2)].name = 'PILOT_1';
assert.equal(inspectSnapshot(JSON.stringify(dupName)).counts.duplicateNames, 1);

const pool = new pg.Pool({ connectionString:url.href });
const client = await pool.connect();
try {
    const fingerprint = createHash('sha256').update(text).digest('hex');
    assert.deepEqual(await importSnapshot(client,snap,fingerprint,true), {status:'applied',boardMatches:true,representedBests:12});
    assert.deepEqual(await importSnapshot(client,snap,fingerprint,true), {status:'already-applied'});
    await assert.rejects(importSnapshot(client,snap,fingerprint,false), /different session policy/);
    const board = await pilotBoard(session);
    assert.deepEqual(board.ranking.map(row=>row.name), [12,10,11,13,8,1,2,3,4,5].map(i=>'Pilot_'+i));
    assert.equal(board.player.id,owner);
    assert.equal(board.player.rank,13);
    assert.equal(board.player.best.date,'2026-01-01');
    assert.equal(board.player.recent.length,1);
    const records = await client.query('SELECT recent FROM flight_records WHERE pilot_id=$1 ORDER BY id DESC', [idFor(3)]);
    assert.deepEqual(records.rows,[{recent:false}]);
    console.log('Migration passed 13 synthetic pilots, full tie ordering, own rank beyond top 10, digest continuity, duplicate detection, and atomic repeat.');
} finally { client.release(); await pool.end(); }
