import { direction, type Steering } from './model-v1';
import { required } from '#lib/dom.ts';

type ControlMode = 'joystick' | 'keys';
type Stick = { id: number; heading: number | null; remainder: number };

const preferenceKey = 'euphoria.last-signal.controls.v1';
const vectors: Readonly<Record<string, [number, number]>> = {
    ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
    ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1]
};
const sector = Math.PI / 4;

export function setupControls(root: HTMLElement, dialog: HTMLDialogElement, signal: AbortSignal) {
    const pickers = root.querySelectorAll<HTMLInputElement>('input[data-steering]');
    const deck = required(dialog, '.flight__deck');
    const rail = required(dialog, '.flight__controls');
    const field = required(dialog, '[data-field]');
    const joystick = required(dialog, '[data-joystick]');
    const thumb = required(joystick, 'span');
    const pad = required(dialog, '[data-direction-pad]');
    const padVectors = [...pad.querySelectorAll<HTMLButtonElement>('[data-vector]')]
        .map(button => [button, (button.dataset.vector ?? '').split(',').map(Number)] as const);
    const touchScreen = matchMedia('(pointer: coarse), (any-pointer: coarse)');
    const keys = new Set<string>();
    const held = new Map<number | string, HTMLButtonElement>();
    let mode: ControlMode = touchScreen.matches ? 'joystick' : 'keys';
    let active = false;
    let stick: Stick | undefined;

    try {
        const saved = localStorage.getItem(preferenceKey);
        if (saved === 'joystick' || saved === 'keys') mode = saved;
    } catch { /* The current visit can still choose a mode. */ }

    function showSelection() {
        for (const option of pickers) option.checked = option.value === mode;
        deck.dataset.steering = mode;
        const steering = mode === 'joystick'
            ? 'Drag the joystick to steer.'
            : 'Use the arrow keys or WASD, or hold a direction on the touch pad.';
        field.setAttribute('aria-label', `Flight field. ${steering} Press P or Escape to pause.`);
    }

    function releasePad(id: number | string) {
        const button = held.get(id);
        if (!button) return;
        held.delete(id);
        if (![...held.values()].includes(button)) delete button.dataset.held;
        if (typeof id === 'number' && button.hasPointerCapture(id)) button.releasePointerCapture(id);
    }

    function releaseStick() {
        if (!stick) return;
        const { id } = stick;
        stick = undefined;
        thumb.style.removeProperty('transform');
        delete joystick.dataset.held;
        if (joystick.hasPointerCapture(id)) joystick.releasePointerCapture(id);
    }

    function clearInput() {
        keys.clear();
        releaseStick();
        for (const id of held.keys()) releasePad(id);
    }

    function setActive(value: boolean) {
        active = value;
        rail.inert = !active;
        if (!active) clearInput();
    }

    for (const option of pickers) {
        option.addEventListener('change', () => {
            if (!active && option.checked) {
                mode = option.value === 'joystick' ? 'joystick' : 'keys';
                clearInput();
                try { localStorage.setItem(preferenceKey, mode); } catch { /* Keep the in-memory preference. */ }
            }
            showSelection();
        }, { signal });
    }
    showSelection();
    setActive(false);

    function moveStick(event: PointerEvent) {
        if (event.pointerId !== stick?.id) return;
        const { left, top, width, height } = joystick.getBoundingClientRect();
        const x = event.clientX - left - width / 2;
        const y = event.clientY - top - height / 2;
        const distance = Math.hypot(x, y);
        const limit = width * .28;
        const scale = distance > limit ? limit / distance : 1;
        thumb.style.transform = `translate(${x * scale}px, ${y * scale}px)`;
        if (distance < width * .09) {
            stick.heading = null;
            stick.remainder = 0;
            return;
        }
        const heading = (Math.atan2(x, -y) / sector + 8) % 8;
        const nearest = Math.round(heading);
        // Ignore subpixel pointer noise close to the exact axes and diagonals.
        stick.heading = Math.abs(heading - nearest) < .025 ? nearest % 8 : heading;
    }

    joystick.addEventListener('pointerdown', event => {
        if (!active || mode !== 'joystick' || stick || event.button !== 0) return;
        event.preventDefault();
        joystick.setPointerCapture(event.pointerId);
        stick = { id: event.pointerId, heading: null, remainder: 0 };
        joystick.dataset.held = '';
        moveStick(event);
    }, { signal });
    joystick.addEventListener('pointermove', moveStick, { signal });

    function holdPad(id: number | string, button: HTMLButtonElement) {
        held.set(id, button);
        button.dataset.held = '';
    }

    pad.addEventListener('pointerdown', event => {
        const button = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-vector]');
        if (!active || mode !== 'keys' || event.button !== 0 || !button) return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        holdPad(event.pointerId, button);
    }, { signal });

    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
        joystick.addEventListener(name, event => {
            if (event.pointerId === stick?.id) releaseStick();
        }, { signal });
        pad.addEventListener(name, event => releasePad(event.pointerId), { signal });
    }

    dialog.addEventListener('keydown', event => {
        if (!active || mode !== 'keys' || event.altKey || event.ctrlKey || event.metaKey) return;
        if (Object.hasOwn(vectors, event.code)) {
            event.preventDefault();
            keys.add(event.code);
        } else if (event.code === 'Space' || event.code === 'Enter') {
            const button = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-vector]');
            if (!button) return;
            event.preventDefault();
            holdPad(event.code, button);
        }
    }, { signal });
    pad.addEventListener('focusout', () => {
        releasePad('Space');
        releasePad('Enter');
    }, { signal });
    window.addEventListener('keyup', event => {
        keys.delete(event.code);
        if (held.has(event.code)) {
            event.preventDefault();
            releasePad(event.code);
        }
    }, { signal });

    signal.addEventListener('abort', clearInput, { once: true });

    function input(): Steering {
        if (mode === 'joystick') {
            if (!stick || stick.heading === null) return 0;
            // Blend neighboring steering commands over fixed ticks. Ranked replay still receives the original 0–8 inputs.
            const lower = Math.floor(stick.heading);
            stick.remainder += stick.heading - lower;
            const upper = stick.remainder >= 1;
            if (upper) stick.remainder--;
            return (lower + Number(upper)) % 8 + 1 as Steering;
        }

        let x = 0;
        let y = 0;
        if (held.size) {
            for (const [button, [dx, dy]] of padVectors) {
                if (!button.hasAttribute('data-held')) continue;
                x += dx;
                y += dy;
            }
        } else {
            for (const key of keys) {
                x += vectors[key][0];
                y += vectors[key][1];
            }
        }
        return direction(Math.sign(x), Math.sign(y));
    }

    return { input, setActive };
}
