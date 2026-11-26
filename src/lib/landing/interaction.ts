import { required } from '#lib/dom.ts';

export function setupLanding(landing: HTMLElement, reduced: MediaQueryList, signal: AbortSignal) {
    const root = document.documentElement;
    const artwork = required(landing, '.scenery__art');
    const field = required(landing, '.scenery__response');
    const emblem = required(landing, '.brand__emblem');
    const button = required<HTMLButtonElement>(emblem, 'button');
    const edition = required<HTMLButtonElement>(landing, '.brand__year-trigger');
    const status = required(landing, '[role="status"]');
    let active = false;
    let inView = true;
    let frame = 0;
    let point: { x: number; y: number; onEmblem: boolean };
    let emblemBounds: DOMRect | undefined;
    let echoTimeout: number | undefined;
    let discoveryTimeout: number | undefined;

    function isVisible() {
        return active && inView && !document.hidden;
    }

    function renderPointer() {
        frame = 0;
        const { x, y, onEmblem } = point;

        const acrossView = x / innerWidth - .5;
        const downView = y / innerHeight - .5;
        const shiftX = acrossView * Math.min(34, innerWidth * .025);
        const shiftY = downView * Math.min(22, innerHeight * .028);
        field.style.setProperty('--light-x', `${acrossView * 112}px`);
        field.style.setProperty('--light-y', `${downView * 73}px`);
        artwork.style.setProperty('--depth-transform', `translate3d(${shiftX}px, ${shiftY}px, 0) scale(1.035)`);

        if (onEmblem) {
            emblemBounds ??= emblem.getBoundingClientRect();
            const across = Math.max(-.5, Math.min(.5, (x - emblemBounds.left) / emblemBounds.width - .5));
            const down = Math.max(-.5, Math.min(.5, (y - emblemBounds.top) / emblemBounds.height - .5));
            button.style.setProperty('--emblem-x', `${across * 7}px`);
            button.style.setProperty('--emblem-y', `${down * 6}px`);
            button.style.setProperty('--emblem-angle', `${across * 1.7}deg`);
            button.style.setProperty('--reflection-x', `${across * 49}%`);
            button.style.setProperty('--reflection-y', `${down * 36}%`);
            emblem.dataset.engaged = '';
        } else {
            resetEmblem();
        }
    }

    function resetEmblem() {
        emblemBounds = undefined;
        if (!emblem.hasAttribute('data-engaged')) return;
        delete emblem.dataset.engaged;
        button.removeAttribute('style');
    }

    function resetPointer() {
        cancelAnimationFrame(frame);
        frame = 0;
        field.removeAttribute('style');
        artwork.style.removeProperty('--depth-transform');
        resetEmblem();
    }

    function syncMotion() {
        const animate = active && !reduced.matches;
        root.toggleAttribute('data-ambient', animate);
        root.style.setProperty('--ambient-play-state', isVisible() ? 'running' : 'paused');
        if (!animate || !isVisible()) resetPointer();
    }

    function resetEcho() {
        clearTimeout(echoTimeout);
        delete emblem.dataset.echo;
        if (status.textContent === 'Emblem illuminated.') status.textContent = '';
    }

    function resetDiscovery() {
        if (!landing.hasAttribute('data-discovery')) return;
        clearTimeout(discoveryTimeout);
        delete landing.dataset.discovery;
        if (status.textContent !== 'Emblem illuminated.') status.textContent = '';
    }

    function discover(detail: 'silver' | 'edition', announcement: string, duration: number) {
        if (!isVisible() || landing.dataset.discovery === detail) return;
        resetDiscovery();
        landing.dataset.discovery = detail;
        status.textContent = announcement;
        discoveryTimeout = window.setTimeout(resetDiscovery, reduced.matches ? 1700 : duration);
    }

    function syncVisibility() {
        if (!isVisible()) resetDiscovery();
        syncMotion();
    }

    function invalidateBounds() {
        emblemBounds = undefined;
    }

    landing.addEventListener('pointermove', event => {
        if (!isVisible() || reduced.matches || event.pointerType !== 'mouse') return;
        point = { x: event.clientX, y: event.clientY, onEmblem: event.target instanceof Node && button.contains(event.target) };
        if (!frame) frame = requestAnimationFrame(renderPointer);
    }, { passive: true, signal });
    landing.addEventListener('pointerleave', resetPointer, { signal });
    window.addEventListener('resize', invalidateBounds, { passive: true, signal });
    window.addEventListener('scroll', invalidateBounds, { passive: true, signal });
    document.addEventListener('visibilitychange', syncVisibility, { signal });
    reduced.addEventListener('change', syncMotion, { signal });

    if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver(([entry]) => {
            inView = entry.isIntersecting;
            syncVisibility();
        });
        observer.observe(landing);
        signal.addEventListener('abort', () => observer.disconnect(), { once: true });
    }

    button.disabled = false;
    button.addEventListener('click', () => {
        if (!active || emblem.hasAttribute('data-echo')) return;
        discover('silver', 'Emblem illuminated.', 1450);
        emblem.dataset.echo = '';
        echoTimeout = window.setTimeout(resetEcho, reduced.matches ? 1700 : 1230);
    }, { signal });

    edition.disabled = false;
    edition.addEventListener('click', () => {
        discover('edition', 'Warm light reveals the details of the 2027 edition.', 2320);
    }, { signal });
    signal.addEventListener('abort', () => {
        resetPointer();
        resetDiscovery();
        resetEcho();
        delete root.dataset.ambient;
        root.style.removeProperty('--ambient-play-state');
    }, { once: true });

    return (enabled: boolean) => {
        active = enabled;
        if (!active) {
            resetDiscovery();
            resetEcho();
        }
        syncVisibility();
    };
}
