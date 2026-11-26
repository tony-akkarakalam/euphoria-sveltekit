import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { advance, createFlight, score } from '../src/lib/game/model-v1.ts';
import { recordMove, replay, traceLength } from '../src/lib/game/replay.ts';
import { createFlightClock } from '../src/lib/game/clock.ts';

const fixtures = JSON.parse(readFileSync(new URL('./replay-v1-fixtures.json', import.meta.url), 'utf8'));
for (const { seed, moves, expected } of fixtures) {
    test(`PHP oracle parity for seed ${seed}`, () => assert.deepEqual(replay(seed, moves), expected));
}

const states = JSON.parse(readFileSync(new URL('./replay-v1-states.json', import.meta.url),'utf8'));
for (const { seed, tick, state } of states) {
    test(`legacy JavaScript state for seed ${seed} at input tick ${tick}`, () => {
        const flight = createFlight(seed);
        for (let i = 1; i <= tick; i++) advance(flight, i % 120 < 60 ? 7 : 3);
        assert.deepEqual(flight,state);
    });
}

test('movement acceleration, diagonals, deceleration, and boundaries', () => {
    const flight = createFlight(1);
    flight.nextWave = 2000;
    advance(flight, 2);
    assert.deepEqual([flight.x, flight.y, flight.vx, flight.vy], [361, 739, 1, -1]);
    for (let i = 0; i < 200; i++) advance(flight, 2);
    assert.deepEqual([flight.x, flight.y, flight.vx, flight.vy], [695, 365, 6, -6]);
    advance(flight, 0);
    assert.deepEqual([flight.vx, flight.vy], [5, -5]);
    for (let i = 0; i < 200; i++) advance(flight, 6);
    assert.deepEqual([flight.x, flight.y], [25, 866]);
});

test('chain, shield, invulnerability, graze, collision, survival and waves', () => {
    const flight = createFlight(1);
    flight.tick = 100;
    flight.nextWave = 900;
    function encounter(kind, x = 360, y = 740, r = 12) {
        flight.objects = [{ id: 1, kind, x, y, r, dx: 0, dy: 0, grazed: false }];
        advance(flight, 0);
    }
    encounter('energy');
    encounter('energy');
    assert.deepEqual([flight.energy, flight.combo, flight.total], [2, 2, 300]);
    encounter('shield');
    assert(flight.shieldUntil > flight.tick);
    encounter('rock');
    assert.deepEqual([flight.hull, flight.shieldUntil], [3, 0]);
    encounter('rock');
    assert.equal(flight.hull, 3);
    flight.tick = flight.invulnerableUntil;
    encounter('rock', 394, 747);
    advance(flight, 0);
    assert.equal(flight.total, 330);
    encounter('rock');
    assert.deepEqual([flight.hull, flight.combo, score(flight)], [2, 1, 330 + Math.floor(flight.tick * .4)]);
    const late = createFlight(3);
    late.tick = late.nextWave = 2400;
    advance(late, 0);
    assert(late.objects.filter(object => object.kind === 'rock').length > 2);
    assert(late.nextWave - late.tick < 88);
});

test('canonical run-length serialization and bounded input validation', () => {
    const moves = [];
    for (const input of [0, 0, 2, 2, 2, 0]) recordMove(moves, input);
    assert.deepEqual(moves, [[2, 0], [3, 2], [1, 0]]);
    assert.equal(traceLength(JSON.parse(JSON.stringify(moves))), 6);
    for (const invalid of [null, [1], [[1, '1']], [[2.5, 0]], [[1, 9]], [[1, 0], [1, 0]], [[0, 0]]]) {
        assert.equal(traceLength(invalid), null);
    }
    assert.equal(replay(1, [[18000, 0], [1, 1]]), null);
    assert.equal(replay(0, [[90, 0]]), null);
});

test('30 Hz replay agrees at 30, 60, 90, 120 and 144 Hz and after pause', () => {
    const snapshots = [30, 60, 90, 120, 144].map(refresh => {
        const flight = createFlight(908071);
        const clock = createFlightClock();
        const tick = () => { advance(flight, flight.tick % 120 < 60 ? 7 : 3); return true; };
        for (let frame = 0; frame <= refresh * 4; frame++) clock.update(frame * 1000 / refresh, tick);
        clock.reset();
        for (let frame = 0; frame <= refresh * 4; frame++) clock.update(60000 + frame * 1000 / refresh, tick);
        assert.equal(flight.tick, 240);
        return flight;
    });
    for (const snapshot of snapshots) assert.deepEqual(snapshot, snapshots[0]);
});
