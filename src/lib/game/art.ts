import { height, width, type Flight, type FlightObject } from './model-v1';

type Point = [number, number];
type Scene = Omit<Flight, 'objects'> & { lastX?: number; lastY?: number; objects: (Pick<FlightObject, 'kind' | 'id' | 'r' | 'x' | 'y'> & Partial<FlightObject>)[] };
const hull: Point[] = [[0,-30],[8,-10],[23,14],[11,11],[0,19],[-11,11],[-23,14],[-8,-10]];
const cabin: Point[] = [[0,-19],[6,-4],[0,5],[-6,-4]];
const leftTrim: Point[] = [[-21,12],[-12,0],[-12,9]];
const rightTrim: Point[] = [[21,12],[12,0],[12,9]];

const TAU = Math.PI * 2;
function surface(w: number, h: number) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is unavailable.');
    return context;
}

function noise(seed: number) {
    return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

function polygon(ctx: CanvasRenderingContext2D, points: Point[], fill: string | CanvasGradient, stroke?: string) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.stroke();
    }
}

function asteroid(seed: number) {
    const ctx = surface(128, 128);
    const random = noise(seed);
    const contour: Point[] = Array.from({ length: 11 }, (_, i) => {
        const angle = i * TAU / 11 - .15 + random() * .26;
        const r = 47 + random() * 13;
        return [64 + Math.cos(angle) * r, 64 + Math.sin(angle) * r];
    });
    const material = ctx.createLinearGradient(22, 12, 102, 113);
    material.addColorStop(0, '#8f9384');
    material.addColorStop(.37, '#42534d');
    material.addColorStop(.72, '#263630');
    material.addColorStop(1, '#101a15');
    polygon(ctx, contour, material, '#8ea7a073');
    ctx.save();
    ctx.clip();
    const center: Point = [45 + random() * 25, 43 + random() * 21];
    contour.forEach((point, i) => polygon(ctx, [center, point, contour[(i + 1) % contour.length]],
        ['#e7dac035', '#a8beac26', '#80583b34', '#080c0a45', '#c8dedd09'][Math.floor(random() * 5)]));
    for (let i = 0; i < 390; i++) {
        const x = random() * 128;
        const y = random() * 128;
        ctx.fillStyle = random() > .5 ? '#c8dedd29' : '#080c0a56';
        ctx.fillRect(x, y, .7 + random() * 2.3, .65 + random() * 1.5);
    }
    ctx.strokeStyle = '#080c0a90';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(...contour[1]);
    ctx.lineTo(79, 70);
    ctx.lineTo(68, 62);
    ctx.lineTo(57, 71);
    ctx.lineTo(37, 62);
    ctx.lineTo(...contour[6]);
    ctx.stroke();
    ctx.restore();
    return ctx.canvas;
}

function starChart() {
    const base = surface(width, height);
    const glow = base.createRadialGradient(285, 185, 8, 330, 275, 670);
    glow.addColorStop(0, '#263630');
    glow.addColorStop(.38, '#111e17');
    glow.addColorStop(1, '#080c0a');
    base.fillStyle = glow;
    base.fillRect(0, 0, width, height);
    const random = noise(1162);
    for (let i = 0; i < 2100; i++) {
        base.fillStyle = i % 10 ? '#c8dedd0a' : '#b69a7240';
        base.fillRect(random() * width, random() * height, .55 + random() * 1.45, .55 + random() * 1.45);
    }
    base.save();
    base.rotate(-.14);
    base.strokeStyle = '#8ea7a021';
    for (const r of [265, 287, 307]) {
        base.beginPath();
        base.ellipse(568, 12, r, r * .62, 0, 0, TAU);
        base.stroke();
    }
    base.strokeStyle = '#b69a7240';
    base.lineWidth = 2;
    base.beginPath();
    base.ellipse(568, 12, 287, 178, 0, 1.08, 2.4);
    base.stroke();
    base.restore();
    return base.canvas;
}

let textures: { chart: HTMLCanvasElement; rocks: HTMLCanvasElement[] } | undefined;

export function flightArtist(canvas: HTMLCanvasElement, reduce: MediaQueryList) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return null;
    const ctx = context;
    const { chart, rocks } = textures ??= { chart: starChart(), rocks: [7739, 9144, 10571, 1709, 869].map(asteroid) };
    const exhaust: Point[] = [[-7, 10], [7, 10], [0, 37]];

    function ship(flight: Scene, blend: number) {
        ctx.save();
        ctx.translate(flight.x * blend + (flight.lastX ?? flight.x) * (1 - blend),
            flight.y * blend + (flight.lastY ?? flight.y) * (1 - blend));
        ctx.rotate(flight.vx * .018);
        if (!reduce.matches && flight.invulnerableUntil > flight.tick && flight.tick % 7 > 3) ctx.globalAlpha = .62;
        const jet = ctx.createLinearGradient(0, 7, 0, 49);
        jet.addColorStop(0, '#c8dedd');
        jet.addColorStop(.32, '#6c8379');
        jet.addColorStop(1, '#1b553c00');
        exhaust[2][1] = 37 + Math.abs(flight.vy);
        polygon(ctx, exhaust, jet);
        const metal = ctx.createLinearGradient(-18, -10, 18, 12);
        metal.addColorStop(0, '#263630');
        metal.addColorStop(.34, '#8ea7a0');
        metal.addColorStop(.55, '#42534d');
        metal.addColorStop(1, '#101a15');
        polygon(ctx, hull, metal, '#c8dedd');
        polygon(ctx, cabin, '#1b553c', '#8ea7a0');
        polygon(ctx, leftTrim, '#b69a72');
        polygon(ctx, rightTrim, '#b69a72');
        if (flight.shieldUntil > flight.tick) {
            ctx.lineWidth = 2;
            ctx.strokeStyle = '#c8deddac';
            ctx.beginPath();
            ctx.arc(0, 0, 35, 0, TAU);
            ctx.stroke();
        }
        ctx.restore();
    }

    return (flight: Scene, blend = 1) => {
        ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
        if (reduce.matches) ctx.drawImage(chart, 0, 0);
        else {
            const drift = 5 + Math.sin(flight.tick / 290) * 3 + flight.vx * .19;
            ctx.drawImage(chart, drift, 4 + Math.cos(flight.tick / 320) * 3, width - 11, height - 9, 0, 0, width, height);
        }
        ctx.fillStyle = '#8ea7a044';
        for (let lane = 0; lane < 7; lane++) {
            const x = 66 + lane * 98;
            ctx.fillRect(x - 6, 32, 12, 1);
            ctx.fillRect(x - 6, height - 30, 12, 1);
        }
        for (const object of flight.objects) {
            const { r } = object;
            const x = object.x - (object.dx || 0) * (1 - blend);
            const y = object.y - (object.dy || 0) * (1 - blend);
            if (y < 4 && y > -56 && object.kind === 'rock') {
                polygon(ctx, [[x - 6, 48], [x + 6, 48], [x, 56]], '#b69a72');
            }
            if (y + r < 0) continue;
            if (object.kind === 'rock') {
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(object.id + (reduce.matches ? 0 : y * .0019));
                ctx.drawImage(rocks[object.id % rocks.length], -r, -r, r * 2, r * 2);
                ctx.restore();
                continue;
            }
            const shield = object.kind === 'shield';
            ctx.save();
            ctx.shadowColor = shield ? '#b69a72' : '#84bba0';
            ctx.shadowBlur = 12;
            polygon(ctx, [[x,y-18],[x+13,y-2],[x+7,y+16],[x-8,y+16],[x-13,y-2]], shield ? '#80583b' : '#1b553c', shield ? '#d5b887' : '#c8dedd');
            ctx.shadowBlur = 0;
            polygon(ctx, [[x,y-14],[x+6,y-2],[x,y+12],[x-6,y-2]], shield ? '#debf93' : '#c8dedd');
            ctx.restore();
        }
        ship(flight, blend);
        if (flight.flash === 'Hull impact' && flight.flashUntil > flight.tick && !reduce.matches) {
            ctx.strokeStyle = '#b69a72a0';
            ctx.lineWidth = 6;
            ctx.strokeRect(0, 0, width, height);
        }
    };
}
