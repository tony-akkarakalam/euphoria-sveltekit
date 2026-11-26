import { required } from '#lib/dom.ts';
import { setupAccount } from './account';
import type { flightArtist } from './art';
import { createFlightClock } from './clock';
import { setupControls } from './controls';
import { formatScore, formatTime } from './format';
import { advance, createFlight, height, hz, modelVersion, rankedLimit, score, width, type Flight, type Segment } from './model-v1';
import type { IssuedRun } from './relay-contract';
import { recordMove } from './replay';

type Mode = 'idle' | 'starting' | 'flight' | 'paused' | 'submitting' | 'over';
const practiceKey = 'euphoria.last-signal.practice.v1';

export function startGame(root: HTMLElement) {
    const events = new AbortController();
    const { signal } = events;
    const options = { signal };
    const get = <T extends HTMLElement = HTMLElement>(name: string) => required<T>(root, `[data-${name}]`);
    const button = (name: string) => get<HTMLButtonElement>(name);
    const dialog = required<HTMLDialogElement>(root, '.signal-flight');
    const canvas = get<HTMLCanvasElement>('field');
    const stage = required(root, '.flight__stage');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const clock = createFlightClock();
    const controls = setupControls(root, dialog, signal);
    const account = setupAccount(get('lobby'), signal);
    const startButton = button('start');
    const rankedButton = button('ranked-start');
    const pauseButton = button('pause');
    const feedback = get('feedback');
    const hud = ['score', 'elapsed', 'energy', 'combo', 'hull', 'best'].map(name => get(name));
    let flight: (Flight & { lastX?: number; lastY?: number }) | undefined;
    let painter: NonNullable<ReturnType<typeof flightArtist>> | null = null;
    let artist: typeof flightArtist | undefined;
    let mode: Mode = 'idle';
    let previousHud = '';
    let frame: number | undefined;
    let best = 0;
    let run: IssuedRun | undefined;
    let trace: Segment[] = [];
    let opener: HTMLButtonElement | undefined;

    try {
        const saved = Number(localStorage.getItem(practiceKey));
        if (Number.isFinite(saved)) best = Math.max(0, saved);
    } catch { /* Practice remains usable without storage. */ }
    showPracticeBest();
    void import('./art').then(module => {
        if (signal.aborted) return;
        artist = module.flightArtist;
        const cover = createFlight(76279);
        cover.x = 481;
        cover.y = 563;
        cover.vx = 5;
        const still = { dx: 0, dy: 0, grazed: false };
        cover.objects = [
            { ...still, x: 137, y: 290, r: 124, id: 4, kind: 'rock' },
            { ...still, x: 596, y: 337, r: 84, id: 3, kind: 'rock' },
            { ...still, x: 387, y: 255, r: 33, id: 2, kind: 'rock' },
            { ...still, x: 580, y: 474, r: 15, id: 6, kind: 'energy' }
        ];
        const paintCover = artist(get<HTMLCanvasElement>('star-chart'), reduced);
        if (!paintCover || typeof dialog.showModal !== 'function') {
            unavailable();
            return;
        }
        paintCover(cover);
        startButton.disabled = rankedButton.disabled = false;
        reduced.addEventListener('change', () => paintCover(cover), options);
    }).catch(unavailable);

    function unavailable() {
        if (!signal.aborted) get('account-message').textContent = 'Last Signal requires Canvas 2D and dialog support.';
    }

    function showPracticeBest() {
        const label = get('practice-best');
        label.hidden = !best;
        label.textContent = best ? `Practice best · ${formatScore(best)}` : '';
    }

    function sizeCanvas() {
        if (!dialog.open) return;
        const fit = Math.min(stage.clientWidth / width, stage.clientHeight / height);
        if (fit <= 0) return;
        const cssWidth = Math.floor(width * fit);
        const cssHeight = Math.floor(height * fit);
        const ratio = Math.min(2, devicePixelRatio || 1);
        const pixelWidth = Math.ceil(cssWidth * ratio);
        const pixelHeight = Math.ceil(cssHeight * ratio);
        if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
        if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
        canvas.style.inlineSize = `${cssWidth}px`;
        canvas.style.blockSize = `${cssHeight}px`;
        if (flight) painter?.(flight);
    }

    function drawHud() {
        if (!flight) return;
        const points = score(flight);
        const elapsed = Math.floor(flight.tick / hz);
        const message = flight.flashUntil > flight.tick ? flight.flash : '';
        if (feedback.textContent !== message) feedback.textContent = message;
        const bestScore = run ? account.player?.best?.score ?? 0 : best;
        const state = `${points}|${elapsed}|${flight.energy}|${flight.combo}|${flight.hull}|${bestScore}`;
        if (previousHud === state) return;
        previousHud = state;
        const values = [formatScore(points), formatTime(elapsed), String(flight.energy), `×${flight.combo}`, String(flight.hull), formatScore(bestScore)];
        hud.forEach((node, i) => { if (node.textContent !== values[i]) node.textContent = values[i]; });
    }

    function tick() {
        if (!flight?.hull) return false;
        flight.lastX = flight.x;
        flight.lastY = flight.y;
        const input = controls.input();
        if (run && flight.tick < rankedLimit) recordMove(trace, input);
        advance(flight, input);
        if (run && flight.tick === rankedLimit + 1) get('flight-mode').textContent = 'Ranked window elapsed';
        return Boolean(flight.hull);
    }

    function loop(now: number) {
        if (mode !== 'flight' || !flight) return;
        const priorTick = flight.tick;
        const blend = clock.update(now, tick);
        painter?.(flight, blend);
        if (flight.tick !== priorTick) drawHud();
        if (flight.hull) frame = requestAnimationFrame(loop);
        else void finish();
    }

    function stopMotion() {
        if (frame !== undefined) cancelAnimationFrame(frame);
        frame = undefined;
        clock.reset();
        controls.setActive(false);
    }

    function overlay(title: string, message: string) {
        get('overlay').hidden = false;
        get('flight-heading').textContent = title;
        get('flight-message').textContent = message;
        button('resume').hidden = mode !== 'paused';
        button('end').hidden = mode !== 'paused';
        button('restart').hidden = mode !== 'over';
        pauseButton.disabled = mode !== 'paused';
        button('exit').disabled = mode === 'submitting';
        get('flight-steering').hidden = mode === 'submitting';
        canvas.inert = true;
        get('flight-heading').focus({ preventScroll: true });
    }

    function launch() {
        stopMotion();
        mode = 'flight';
        get('overlay').hidden = true;
        pauseButton.disabled = false;
        pauseButton.textContent = 'Pause';
        canvas.inert = false;
        controls.setActive(true);
        canvas.focus({ preventScroll: true });
        frame = requestAnimationFrame(loop);
        if (document.hidden) pause();
    }

    async function start(wantsRanked: boolean, source?: HTMLButtonElement) {
        if ((mode !== 'idle' && mode !== 'over') || !artist) return;
        painter ??= artist(canvas, reduced);
        if (!painter) return unavailable();
        opener ??= source;
        mode = 'starting';
        startButton.disabled = rankedButton.disabled = true;
        button('restart').disabled = true;
        run = undefined;
        if (wantsRanked && account.player) {
            try {
                const issued = await account.issueRun();
                if (issued.version !== modelVersion) throw new Error('This flight belongs to a different rules version.');
                run = issued;
            } catch (error) {
                if (!signal.aborted) {
                    const detail = error instanceof Error ? error.message : 'Ranked flights are temporarily unavailable.';
                    get('account-message').textContent = `${detail} Starting practice.`;
                }
            }
        }
        if (signal.aborted || mode !== 'starting') return;
        const seed = run?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0] % 2147483646 + 1;
        flight = createFlight(seed);
        trace = [];
        get('flight-mode').textContent = run ? 'Ranked transmission' : 'Practice transmission';
        if (!dialog.open) dialog.showModal();
        sizeCanvas();
        drawHud();
        startButton.disabled = rankedButton.disabled = button('restart').disabled = false;
        launch();
    }

    function pause() {
        if (mode !== 'flight' || !flight) return;
        mode = 'paused';
        stopMotion();
        painter?.(flight);
        pauseButton.textContent = 'Resume';
        overlay('Link paused', 'The flight is on hold. Resume when you’re ready.');
    }

    async function finish() {
        if ((mode !== 'flight' && mode !== 'paused') || !flight) return;
        stopMotion();
        painter?.(flight);
        const points = score(flight);
        if (!run) {
            best = Math.max(best, points);
            try { localStorage.setItem(practiceKey, String(best)); } catch { /* Keep the current visit's best. */ }
            showPracticeBest();
        }
        drawHud();
        const summary = `${formatScore(points)} points · ${formatTime(Math.floor(flight.tick / hz))} survival · ${flight.energy} energy.`;
        const title = flight.hull ? 'Flight concluded' : 'Transmission lost';
        mode = run && flight.tick <= rankedLimit ? 'submitting' : 'over';
        const detail = mode === 'submitting' ? 'Verifying flight…' : run ? 'Ranked verification window exceeded.' : 'Practice flight.';
        overlay(title, `${summary} ${detail}`);
        if (mode !== 'submitting' || !run) return;
        let result;
        try {
            const accepted = await account.submit({ token: run.token, moves: trace });
            result = `${formatScore(accepted.score)} verified points${accepted.personalBest ? ' · new personal best' : ''}.`;
        } catch (error) {
            result = error instanceof Error ? error.message : 'Shared records are currently unavailable.';
        }
        if (signal.aborted) return;
        mode = 'over';
        drawHud();
        overlay(title, `${summary} ${result}`);
    }

    function close() {
        if (mode === 'starting' || mode === 'submitting') return;
        stopMotion();
        mode = 'idle';
        flight = undefined;
        dialog.close();
        (opener ?? startButton).focus({ preventScroll: true });
        opener = undefined;
    }

    const resize = new ResizeObserver(sizeCanvas);
    resize.observe(stage);
    startButton.addEventListener('click', () => void start(false, startButton), options);
    rankedButton.addEventListener('click', () => void start(true, rankedButton), options);
    button('restart').addEventListener('click', () => void start(Boolean(run)), options);
    pauseButton.addEventListener('click', () => mode === 'paused' ? launch() : pause(), options);
    button('resume').addEventListener('click', launch, options);
    button('end').addEventListener('click', finish, options);
    button('exit').addEventListener('click', close, options);
    dialog.addEventListener('cancel', event => {
        event.preventDefault();
        if (mode === 'flight') pause();
        else if (mode === 'paused') launch();
        else if (mode === 'over') close();
    }, options);
    dialog.addEventListener('keydown', event => {
        if (event.code === 'KeyP' && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey) {
            event.preventDefault();
            if (mode === 'flight') pause();
            else if (mode === 'paused') launch();
        }
    }, options);
    window.addEventListener('blur', pause, options);
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }, options);
    return () => {
        stopMotion();
        resize.disconnect();
        events.abort();
        if (dialog.open) dialog.close();
    };
}
