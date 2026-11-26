export function startMetalCursor(): () => void {
    const events = new AbortController();
    const { signal } = events;
    const available = matchMedia('(any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)');
    const root = document.documentElement;
    const cursor = document.createElement('span');
    cursor.className = 'metal-cursor';
    cursor.setAttribute('aria-hidden', 'true');
    const parts = ['mote', 'mote', 'mote', 'ring', 'tip'].map(kind => {
        const piece = document.createElement('i');
        piece.className = `metal-cursor__${kind}`;
        cursor.append(piece);
        return piece;
    });
    const trail = parts.slice(0, 3).map(node => ({ node, x: 0, y: 0 }));
    const [ring, tip] = parts.slice(3);
    let x = 0;
    let y = 0;
    let frame = 0;
    let target: Element | undefined;
    let drag: Element | null | undefined;
    let kick: number | undefined;
    let needsHitTest = false;
    const changes = new MutationObserver(refresh);
    const action = 'a[href], button, summary, label[for], select, [role="button"], [role="link"]';
    const text = 'textarea, input:not([type]), input:is([type="text"], [type="search"], [type="email"], [type="url"], [type="tel"], [type="password"]), [contenteditable]:not([contenteditable="false"]), p, h1, h2, h3, code, pre, td, dd, dt, output, .terminal__log, .countdown__value, .countdown__label';
    const range = 'input[type="range"]';
    const trailModes = new Set<string | undefined>(['rest', 'action', 'help']);

    function place(node: HTMLElement, left: number, top: number) {
        node.style.transform = `translate3d(${left}px,${top}px,0)`;
    }

    function draw() {
        frame = 0;
        if (needsHitTest) {
            needsHitTest = false;
            const hit = document.elementFromPoint(x, y);
            if (!hit) return hide();
            update(hit);
        }
        if (!trailModes.has(cursor.dataset.mode)) return;
        let moving = false;
        trail.forEach((dot, index) => {
            dot.x += (x - dot.x) * (.59 - index * .11);
            dot.y += (y - dot.y) * (.59 - index * .11);
            let distance = Math.hypot(x - dot.x, y - dot.y);
            if (distance > 44) {
                dot.x = x + (dot.x - x) * 44 / distance;
                dot.y = y + (dot.y - y) * 44 / distance;
                distance = 44;
            }
            place(dot.node, dot.x + 4, dot.y + 7);
            dot.node.style.opacity = String(Math.min(distance / 34, .44 - index * .11));
            moving ||= distance > .6;
        });
        if (moving) frame = requestAnimationFrame(draw);
    }

    function resetTrail() {
        for (const dot of trail) {
            dot.x = x;
            dot.y = y;
            dot.node.style.opacity = '0';
        }
    }

    function hide() {
        delete root.dataset.metal;
        delete cursor.dataset.visible;
        delete cursor.dataset.press;
        cancelAnimationFrame(frame);
        clearTimeout(kick);
        changes.disconnect();
        frame = 0;
        needsHitTest = false;
        target = drag = undefined;
    }

    function update(element: Element) {
        target = element;
        const layer = element.closest('dialog[open]') ?? document.body;
        if (cursor.parentElement !== layer) {
            drag = undefined;
            layer.append(cursor);
        }

        let mode = 'rest';
        if (drag) mode = 'grabbing';
        else if (element.closest('[aria-busy="true"]')) mode = 'wait';
        else if (element.closest(':disabled, [aria-disabled="true"]')) mode = 'disabled';
        else if (element.closest(range)) mode = 'grab';
        else if (element.closest('[data-cursor="help"]')) mode = 'help';
        else if (element.closest(action)) mode = 'action';
        else if (element.closest('.doomsday[data-scanning] .receiver__message')) mode = 'progress';
        else if (element.closest(text)) mode = 'text';

        if (cursor.dataset.mode !== mode) {
            if (!trailModes.has(mode) || !trailModes.has(cursor.dataset.mode)) resetTrail();
            cursor.dataset.mode = mode;
        }
    }

    function refresh() {
        if (!cursor.hasAttribute('data-visible')) return;
        needsHitTest = true;
        if (!frame) frame = requestAnimationFrame(draw);
    }

    function move(event: PointerEvent) {
        if (event.pointerType !== 'mouse' || !available.matches || document.hidden || !(event.target instanceof Element)) return hide();
        const moved = x !== event.clientX || y !== event.clientY;
        x = event.clientX;
        y = event.clientY;
        if (target !== event.target || event.type === 'pointerdown') update(event.target);
        if (!cursor.hasAttribute('data-visible')) {
            resetTrail();
            root.dataset.metal = '';
            cursor.dataset.visible = '';
            changes.observe(root, { subtree: true, attributeFilter: ['open', 'hidden', 'disabled', 'aria-disabled', 'aria-busy', 'inert', 'data-scanning', 'data-view'] });
        }
        if (moved || !tip.style.transform) place(tip, x, y);
        if (moved && !frame && trailModes.has(cursor.dataset.mode)) frame = requestAnimationFrame(draw);
    }

    document.addEventListener('pointermove', move, { capture: true, passive: true, signal });
    root.addEventListener('pointerleave', hide, { signal });
    document.addEventListener('pointerdown', event => {
        move(event);
        if (!cursor.hasAttribute('data-visible') || event.button !== 0) return;
        if (cursor.dataset.mode === 'grab' && target) {
            drag = target.closest(range);
            update(target);
            return;
        }
        if (!trailModes.has(cursor.dataset.mode)) return;
        clearTimeout(kick);
        place(ring, x, y);
        cursor.dataset.press = '';
        kick = window.setTimeout(() => { delete cursor.dataset.press; }, 330);
    }, { capture: true, passive: true, signal });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        document.addEventListener(event, () => {
            if (!drag) return;
            drag = undefined;
            refresh();
        }, { capture: true, passive: true, signal });
    }
    window.addEventListener('scroll', refresh, { capture: true, passive: true, signal });
    document.addEventListener('visibilitychange', hide, { signal });
    window.addEventListener('blur', hide, { signal });
    available.addEventListener('change', hide, { signal });

    return () => {
        events.abort();
        hide();
        cursor.remove();
    };
}
