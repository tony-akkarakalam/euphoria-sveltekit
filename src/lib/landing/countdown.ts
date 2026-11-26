import { required } from '#lib/dom.ts';
import { countdownConfig } from './countdown-config';

type CountdownUnit = { current: HTMLElement; prior: HTMLElement; animations: Animation[] };

export function resolveTarget({ target, timeZone }: { target: unknown; timeZone: unknown }) {
    if (typeof target !== 'string' || typeof timeZone !== 'string' || !timeZone
        || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:[+-]\d{2}:\d{2}|Z)$/.test(target)) {
        return null;
    }

    const timestamp = Date.parse(target);
    if (!Number.isFinite(timestamp)) return null;

    try {
        // Round-trip the instant through the configured zone to reject normalized dates and wrong offsets.
        const formatter = new Intl.DateTimeFormat('en-GB', {
            timeZone,
            year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', second: '2-digit',
            hourCycle: 'h23'
        });
        const { year, month, day, hour, minute, second } = Object.fromEntries(
            formatter.formatToParts(timestamp).map(({ type, value }) => [type, value])
        );
        const local = `${year.padStart(4, '0')}-${month}-${day}T${hour}:${minute}:${second}`;
        return local === target.slice(0, 19) ? timestamp : null;
    } catch {
        return null;
    }
}

function cancelMotion(unit: CountdownUnit) {
    unit.animations.forEach(animation => animation.cancel());
    unit.animations = [];
}

function paintUnit(unit: CountdownUnit, value: number, animated: boolean) {
    const next = String(value).padStart(2, '0');
    const previous = unit.current.textContent ?? '';
    if (next === previous) return;

    cancelMotion(unit);
    unit.current.textContent = next;
    unit.current.style.setProperty('--fit', String(Math.min(1, 2.55 / next.length)));
    if (!animated || typeof unit.current.animate !== 'function') return;

    unit.prior.textContent = previous;
    unit.prior.style.setProperty('--fit', String(Math.min(1, 2.55 / previous.length)));
    unit.animations = [
        unit.prior.animate([
            { transform: 'translateY(0)', opacity: 1 },
            { transform: 'translateY(-48%)', opacity: 0 }
        ], { duration: 230, easing: 'cubic-bezier(.45, 0, .63, .72)' }),
        unit.current.animate([
            { transform: 'translateY(44%)', opacity: .18 },
            { transform: 'translateY(0)', opacity: 1 }
        ], { duration: 330, easing: 'cubic-bezier(.19, .7, .25, 1)' })
    ];
}

export function setupCountdown(countdown: HTMLElement, reducedMotion: MediaQueryList, signal: AbortSignal) {
    const configuredTarget = resolveTarget(countdownConfig);
    if (configuredTarget === null) return null;
    const target: number = configuredTarget;

    const status = required(countdown, '.countdown__status');
    const dial = required(countdown, '.countdown__dial');
    const units: CountdownUnit[] = Array.from(dial.querySelectorAll('.countdown__unit'), unit => ({
        current: required(unit, '.countdown__value'),
        prior: required(unit, '.countdown__prior'),
        animations: []
    }));
    let active = false;
    let tickMotion = true;
    let timeout: number | undefined;

    function paint(remaining: number, animated: boolean) {
        const seconds = Math.ceil(Math.max(0, remaining) / 1000);
        const state = seconds > 0 ? 'running' : 'ended';
        if (countdown.dataset.state !== state) {
            countdown.dataset.state = state;
            status.textContent = state === 'ended' ? 'COUNTDOWN COMPLETE' : '';
        }

        const values = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24,
            Math.floor(seconds / 60) % 60, seconds % 60];
        units.forEach((unit, index) => paintUnit(unit, values[index], animated));
    }

    function sync(animated = false) {
        clearTimeout(timeout);
        if (!active || document.hidden) {
            units.forEach(cancelMotion);
            return;
        }

        const remaining = target - Date.now();
        paint(remaining, animated && tickMotion && !reducedMotion.matches);
        if (remaining > 0) {
            timeout = window.setTimeout(() => sync(true), remaining % 1000 || 1000);
        }
    }

    paint(target - Date.now(), false);
    dial.removeAttribute('aria-hidden');
    document.addEventListener('visibilitychange', () => sync(), { signal });
    reducedMotion.addEventListener('change', () => units.forEach(cancelMotion), { signal });
    signal.addEventListener('abort', () => {
        clearTimeout(timeout);
        units.forEach(cancelMotion);
    }, { once: true });

    return (enabled: boolean, animateTicks = true) => {
        if (active === enabled && tickMotion === animateTicks) return;
        active = enabled;
        tickMotion = animateTicks;
        sync();
    };
}
