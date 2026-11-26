import { hz } from './model-v1.ts';

const step = 1000 / hz;

export function createFlightClock() {
    let previous: number | undefined;
    let pending = 0;
    return {
        reset() { previous = undefined; pending = 0; },
        update(now: number, tick: () => boolean) {
            pending += Math.max(0, Math.min(167, now - (previous ?? now)));
            previous = now;
            while (pending + 1e-7 >= step) {
                pending = Math.max(0, pending - step);
                if (!tick()) break;
            }
            return Math.min(1, pending / step);
        }
    };
}
