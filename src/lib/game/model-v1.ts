export const modelVersion = 1;
export type Steering = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type Segment = [ticks: number, direction: Steering];

export interface FlightObject {
    id: number;
    kind: 'rock' | 'shield' | 'energy';
    x: number;
    y: number;
    r: number;
    dx: number;
    dy: number;
    grazed: boolean;
}

export const width = 720;
export const height = 900;
export const hz = 30;
export const rankedLimit = 18000;

const steering = [[0, 0], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]] as const;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const moveToward = (value: number, target: number) => value + Math.sign(target - value);

export function createFlight(seed: number) {
    return {
        rng: seed, tick: 0, nextWave: 38, wave: 0, serial: 0,
        x: 360, y: 740, vx: 0, vy: 0, hull: 3, shieldUntil: 0,
        invulnerableUntil: 0, total: 0, energy: 0, combo: 1, lastEnergy: -180,
        objects: [] as FlightObject[], flash: '', flashUntil: 0
    };
}

export type Flight = ReturnType<typeof createFlight>;

export function score(flight: Flight) {
    return Math.floor(flight.tick * 12 / hz) + flight.total;
}

export function direction(x: number, y: number): Steering {
    if (!x && !y) return 0;
    return (Math.round(Math.atan2(x, -y) / (Math.PI / 4)) + 8) % 8 + 1 as Steering;
}

function random(flight: Flight, max: number) {
    flight.rng = flight.rng * 48271 % 2147483647;
    return flight.rng % max;
}

function spawn(flight: Flight) {
    flight.wave++;
    const difficulty = Math.min(8, Math.floor(flight.tick / 330));
    const lane = random(flight, 7);
    const pattern = flight.wave % 3;
    const count = Math.min(5, 2 + Math.floor(difficulty / 2));
    for (let i = 0; i < count; i++) {
        const offset = pattern === 0 ? i + 1 : pattern === 1 ? 6 - i : (i * 2 + 1) % 7;
        const column = (lane + offset) % 7;
        const r = 23 + random(flight, 21) + Math.floor(difficulty / 2);
        flight.objects.push({ id: ++flight.serial, kind: 'rock', x: 66 + column * 98, y: -r - i * (pattern === 1 ? 52 : 21), r,
            dx: pattern === 2 ? (column < lane ? -1 : 1) : 0, dy: 5 + Math.floor(difficulty / 2) + random(flight, 3), grazed: false });
    }
    const shield = flight.wave % 6 === 0;
    flight.objects.push({ id: ++flight.serial, kind: shield ? 'shield' : 'energy', x: 66 + lane * 98, y: -22,
        r: 16, dx: 0, dy: 5 + Math.floor(difficulty / 3), grazed: false });
    flight.nextWave = flight.tick + Math.max(29, 88 - difficulty * 7);
}

function feedback(flight: Flight, flash: string) {
    flight.flash = flash;
    flight.flashUntil = flight.tick + 26;
}

export function advance(flight: Flight, input: Steering) {
    if (!flight.hull) return;
    flight.tick++;
    const [x, y] = steering[input];
    const speed = x && y ? 6 : 8;
    flight.vx = moveToward(flight.vx, x * speed);
    flight.vy = moveToward(flight.vy, y * speed);
    flight.x = clamp(flight.x + flight.vx, 25, width - 25);
    flight.y = clamp(flight.y + flight.vy, 365, height - 34);
    if (flight.tick >= flight.nextWave) spawn(flight);
    if (flight.tick - flight.lastEnergy > 180) flight.combo = 1;

    const objects = flight.objects;
    let remaining = 0;
    for (let i = 0; i < objects.length; i++) {
        const object = objects[i];
        if (moveObject(flight, object)) objects[remaining++] = object;
    }
    objects.length = remaining;
}

function moveObject(flight: Flight, object: FlightObject) {
    object.x += object.dx;
    object.y += object.dy;
    if (object.y > height + 55) return false;
    const dx = object.x - flight.x;
    const dy = object.y - flight.y;
    const distance = dx * dx + dy * dy;
    const reach = object.r + 12;
    if (object.kind !== 'rock') {
        if (distance > reach * reach) return true;
        if (object.kind === 'shield') {
            flight.shieldUntil = flight.tick + 180;
            feedback(flight, 'Shield charged');
        } else {
            flight.combo = flight.tick - flight.lastEnergy <= 180 ? Math.min(5, flight.combo + 1) : 1;
            flight.lastEnergy = flight.tick;
            flight.energy++;
            flight.total += 100 * flight.combo;
            feedback(flight, `+${100 * flight.combo} energy recovery`);
        }
        return false;
    }
    if (distance <= reach * reach) {
        if (flight.tick < flight.invulnerableUntil) return true;
        flight.invulnerableUntil = flight.tick + 36;
        flight.combo = 1;
        flight.lastEnergy = -180;
        if (flight.shieldUntil > flight.tick) {
            flight.shieldUntil = 0;
            feedback(flight, 'Shield absorbed impact');
        } else {
            flight.hull--;
            feedback(flight, flight.hull ? 'Hull impact' : 'Transmission lost');
        }
        return false;
    }
    const graze = object.r + 33;
    if (!object.grazed && dy > 3 && distance <= graze * graze && flight.tick >= flight.invulnerableUntil) {
        object.grazed = true;
        flight.total += 30;
        feedback(flight, '+30 close passage');
    }
    return true;
}
