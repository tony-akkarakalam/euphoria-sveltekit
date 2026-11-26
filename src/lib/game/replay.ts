import { advance, createFlight, hz, rankedLimit, score, type Segment, type Steering } from './model-v1.ts';

export function traceLength(value: unknown): number | null {
    if (!Array.isArray(value) || value.length > rankedLimit) return null;
    let ticks = 0;
    let previous = -1;
    for (const segment of value) {
        if (!Array.isArray(segment) || segment.length !== 2) return null;
        const [length, direction] = segment;
        if (!Number.isInteger(length) || length < 1 || length > rankedLimit
            || !Number.isInteger(direction) || direction < 0 || direction > 8 || direction === previous) return null;
        previous = direction;
        ticks += length;
    }
    return ticks;
}

export function recordMove(trace: Segment[], input: Steering) {
    const segment = trace.at(-1);
    if (segment?.[1] === input) segment[0]++;
    else trace.push([1, input]);
}

export function replay(seed: number, moves: readonly Segment[]) {
    const ticks = traceLength(moves);
    if (ticks === null || ticks > rankedLimit || !Number.isInteger(seed) || seed < 1 || seed > 2147483646) return null;
    const flight = createFlight(seed);
    for (const [length, input] of moves) {
        for (let i = 0; i < length; i++) {
            if (flight.hull <= 0) return null;
            advance(flight, input);
        }
    }
    return { score: score(flight), seconds: Math.floor(flight.tick / hz), energy: flight.energy,
        ticks: flight.tick, hull: flight.hull, wave: flight.wave };
}
