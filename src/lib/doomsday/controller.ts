import { required } from '#lib/dom.ts';
import type { MotionLibrary } from '#lib/intro/motion.ts';
import { createDoomsdayProgress, transmissions } from './progress';
import { setupDoomsdayTerminal } from './terminal';
import { playRevelation } from './revelation';

type DoomsdayOptions = {
    signal: AbortSignal;
    reduced: MediaQueryList;
    getMotion(): Promise<MotionLibrary | null>;
    onOpen(): void;
    onClose(): void;
};
type Carrier = (typeof transmissions)[number];

const carrierPattern = 'The carrier repeats in pairs. A gap separates each pair.';
const diagnostics = [
    [
        'THE SILENCE STARTS AT THE LOW EDGE.',
        'THE WARNING OCCUPIES THE FIRST PAIR.',
        'THE FIRST STEP OUT OF THE INITIAL SILENCE CARRIES THE WARNING.'
    ],
    [
        'THE DESTINATION IS BETWEEN THE OTHER CARRIERS.',
        'THE WARNING AND THE DESTINATION ARE SEPARATED BY A GAP.',
        'THE FIRST STEP ABOVE THAT GAP CARRIES THE COORDINATES.'
    ],
    [
        'THE KEY IS IN THE UPPER REACHES OF THE BAND.',
        'THE LAST SILENCE PRECEDES THE KEY.',
        'THE KEY OCCUPIES THE FINAL TWO ADJACENT STEPS.'
    ]
];

export function setupDoomsday(dialog: HTMLDialogElement, { signal, reduced, getMotion, onOpen, onClose }: DoomsdayOptions) {
    const options = { signal };
    const progress = createDoomsdayProgress();
    const panels = [...dialog.querySelectorAll<HTMLElement>('[data-panel]')];
    const terminalLinks = dialog.querySelectorAll<HTMLElement>('[data-open="terminal"]');
    const revelationLinks = dialog.querySelectorAll<HTMLElement>('.doomsday__final-link');
    const frequency = required<HTMLInputElement>(dialog, '#carrier-frequency');
    const frequencyText = required(dialog, '[data-frequency]');
    const strength = required<HTMLMeterElement>(dialog, '#carrier-strength');
    const fragments = required(dialog, '[data-fragments]');
    const scanState = required(dialog, '[data-scan-state]');
    const scanTitle = required(dialog, '[data-scan-title]');
    const scanCopy = required(dialog, '[data-scan-copy]');
    const scanNote = required(dialog, '[data-scan-note]');
    const diagnostic = required(dialog, '[data-diagnostic]');
    const terminal = setupDoomsdayTerminal(required(dialog, '[data-panel="terminal"]'), progress, {
        close, onHandshake: updateAccess, signal
    });
    let trigger: HTMLElement | undefined;
    let scanTimeout: number | undefined;
    let motion: gsap.Context | undefined;
    let library: MotionLibrary | undefined;
    let viewportEvents: AbortController | undefined;
    let closing = false;
    let scene = 0;
    let quietScans = 0;

    function updateReadout() {
        const value = Number(frequency.value);
        const display = (value / 10).toFixed(1);
        frequencyText.textContent = display;
        frequency.setAttribute('aria-valuetext', `${display} megahertz`);
        const carrier = transmissions.find(({ from, to }) => value >= from && value <= to);
        const distance = Math.min(...transmissions.map(({ from, to }) => Math.max(from - value, value - to, 0)));
        strength.value = carrier ? 94 : 24 - 8 * Math.min(distance, 2);
        return carrier;
    }

    function updateAccess() {
        const state = progress.value;
        fragments.textContent = `${state.received.length} / ${transmissions.length} fragments recovered`;
        for (const link of terminalLinks) link.hidden = !state.terminalUnlocked;
        for (const link of revelationLinks) link.hidden = !state.complete;
        showDiagnostic();
    }

    function nextFragmentIndex() {
        return transmissions.findIndex(({ id }) => !progress.value.received.includes(id));
    }

    function showDiagnostic() {
        const index = nextFragmentIndex();
        const tier = progress.value.diagnostics?.[index] ?? 0;
        const note = diagnostics[index]?.[tier - 1];
        diagnostic.hidden = !note;
        const copy = note ? `Residual diagnostic / 0${tier} · ${note}` : '';
        if (diagnostic.textContent !== copy) diagnostic.textContent = copy;
    }

    function recordQuietScan() {
        const index = nextFragmentIndex();
        if (index < 0) return;
        const tiers = [...(progress.value.diagnostics ?? [0, 0, 0])];
        if (tiers[index] >= diagnostics[index].length || ++quietScans < 2) return;
        quietScans = 0;
        tiers[index]++;
        progress.record({ diagnostics: tiers });
        showDiagnostic();
    }

    function showSignal(state: string, title: string, copy: string, note = '') {
        scanState.textContent = state;
        scanTitle.textContent = title;
        scanCopy.textContent = copy;
        scanNote.textContent = note;
        scanNote.hidden = !note;
    }

    function showTransmission(carrier: Carrier) {
        showSignal(`Fragment 0${carrier.id} / recovered`, carrier.title, carrier.message, carrier.note);
    }

    function stopScan() {
        clearTimeout(scanTimeout);
        scanTimeout = undefined;
        delete dialog.dataset.scanning;
    }

    frequency.addEventListener('input', () => {
        if (!dialog.open || closing || dialog.dataset.view !== 'receiver') return;
        stopScan();
        const carrier = updateReadout();
        dialog.dataset.scanning = '';
        showSignal('Scanning carrier', '', 'Checking the selected frequency.');
        scanTimeout = window.setTimeout(() => {
            stopScan();
            if (!carrier) {
                showSignal('No stable carrier', '', 'The carrier drops out between pairs.');
                recordQuietScan();
                return;
            }
            if (!progress.value.received.includes(carrier.id)) quietScans = 0;
            progress.record({ received: [...progress.value.received, carrier.id] });
            showTransmission(carrier);
            updateAccess();
        }, 340);
    }, options);

    function stopMotion() {
        scene++;
        motion?.revert();
        motion = undefined;
    }

    function playScene(panel: HTMLElement) {
        if (reduced.matches || document.hidden) return;
        const request = scene;
        void getMotion().then(gsap => {
            if (!gsap || signal.aborted || request !== scene || !dialog.open || document.hidden || reduced.matches) return;
            library = gsap;
            motion = gsap.context(() => {
                if (panel.dataset.panel === 'revelation') {
                    playRevelation(gsap, panel);
                    return;
                }
                gsap.from(panel.querySelectorAll('[data-beat]'), {
                    opacity: .22, y: 9,
                    stagger: .072, duration: .43, ease: 'power2.out'
                });
            }, panel);
        });
    }

    function showPanel(view?: string) {
        if (closing || view === 'terminal' && !progress.value.terminalUnlocked) return;
        if (view === 'revelation' && !progress.value.complete) return;
        const panel = panels.find(candidate => candidate.dataset.panel === view);
        if (!panel) return;

        stopMotion();
        stopScan();
        dialog.dataset.view = view;
        for (const candidate of panels) candidate.hidden = candidate !== panel;
        const heading = required(panel, 'h2');
        dialog.setAttribute('aria-labelledby', heading.id);
        if (view === 'receiver') {
            progress.record({ receiver: true });
            const carrier = updateReadout();
            if (carrier && progress.value.received.includes(carrier.id)) showTransmission(carrier);
            else {
                const archive = transmissions.findLast(({ id }) => progress.value.received.includes(id));
                showSignal('Listening', '', carrierPattern, archive?.note);
            }
        }
        if (view === 'terminal') terminal.showContext();
        updateAccess();
        dialog.scrollTop = 0;
        if (view === 'terminal' && matchMedia('(pointer: fine)').matches) terminal.input.focus({ preventScroll: true });
        else heading.focus({ preventScroll: true });
        playScene(panel);
    }

    function close() {
        if (!dialog.open || closing) return;
        closing = true;
        stopMotion();
        stopScan();
        const gsap = library;
        if (!gsap || reduced.matches || document.hidden) {
            dismiss();
            return;
        }

        dialog.dataset.closing = '';
        motion = gsap.context(() => {
            gsap.to(dialog, { opacity: 0, duration: .2, ease: 'sine.in', onComplete: dismiss });
        });
    }

    dialog.addEventListener('cancel', event => {
        event.preventDefault();
        close();
    }, options);
    dialog.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        close();
    }, options);
    function dismiss() {
        dialog.close();
        restoreLanding();
    }

    function restoreLanding() {
        if (dialog.open || !trigger) return;
        stopMotion();
        stopScan();
        viewportEvents?.abort();
        dialog.style.removeProperty('--signal-height');
        dialog.style.removeProperty('--signal-top');
        delete dialog.dataset.paused;
        closing = false;
        delete dialog.dataset.closing;
        onClose();
        const opener = trigger;
        trigger = undefined;
        opener.focus({ preventScroll: true });
    }
    dialog.addEventListener('close', restoreLanding, options);
    required(dialog, '[data-return]').addEventListener('click', close, options);
    for (const link of dialog.querySelectorAll<HTMLElement>('[data-open]')) {
        link.addEventListener('click', () => showPanel(link.dataset.open), options);
    }

    document.addEventListener('visibilitychange', () => {
        if (!dialog.open) return;
        dialog.toggleAttribute('data-paused', document.hidden);
        if (!document.hidden) return;
        if (closing) {
            dismiss();
            return;
        }
        stopMotion();
        if (scanTimeout !== undefined) {
            stopScan();
            showSignal('Scan paused', '', 'Adjust the frequency to resume.');
        }
    }, options);
    reduced.addEventListener('change', () => {
        if (!dialog.open || !reduced.matches) return;
        if (closing) dismiss();
        else stopMotion();
    }, options);

    signal.addEventListener('abort', () => {
        stopMotion();
        stopScan();
        viewportEvents?.abort();
        if (dialog.open) dialog.close();
    }, { once: true });

    return (opener: HTMLElement) => {
        if (dialog.open || closing) return;
        trigger = opener;
        onOpen();
        dialog.showModal();
        const viewport = window.visualViewport;
        if (viewport) {
            viewportEvents = new AbortController();
            const fitViewport = () => {
                dialog.style.setProperty('--signal-height', `${viewport.height}px`);
                dialog.style.setProperty('--signal-top', `${viewport.offsetTop}px`);
            };
            viewport.addEventListener('resize', fitViewport, { signal: viewportEvents.signal });
            viewport.addEventListener('scroll', fitViewport, { signal: viewportEvents.signal });
            fitViewport();
        }
        progress.record({ broadcast: true });
        showPanel('broadcast');
    };
}
