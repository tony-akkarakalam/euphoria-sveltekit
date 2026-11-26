import { required } from '#lib/dom.ts';
import { setupCountdown } from '#lib/landing/countdown.ts';
import { setupLanding } from '#lib/landing/interaction.ts';
import { playIntroFilm } from './media';
import { errorName } from './diagnostics';
import { motionLibrary, revealIdentity, revealWithoutGSAP, type RevealMotion } from './motion';

type IntroRun = {
    film: AbortController;
    replaying: boolean;
    revealing?: boolean;
    motion?: RevealMotion;
    visibility?: () => void;
};

export function startTeaser(): () => void {
    const events = new AbortController();
    const { signal } = events;
    const options = { signal };
    const root = document.documentElement;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const motionWait = 440;
    const intro = required<HTMLDialogElement>(document, '#intro');
    const nativeDialog = typeof intro.showModal === 'function';
    const trace = window.euphoriaIntroDebug?.log;
    const gate = required(intro, '.intro__gate');
    const enter = required<HTMLButtonElement>(intro, '.intro__enter');
    const skip = required<HTMLButtonElement>(intro, '.intro__skip');
    const media = required(intro, '.intro__media');
    const video = required<HTMLVideoElement>(media, 'video');
    const canvas = required<HTMLCanvasElement>(media, 'canvas');
    const poster = required<HTMLImageElement>(media, '.intro__poster');
    const doomsday = required<HTMLDialogElement>(document, '#doomsday');
    const landing = required(document, '#landing');
    const headline = required(landing, 'h1');
    const replay = required<HTMLButtonElement>(landing, '.landing__replay');
    const clue = required<HTMLButtonElement>(landing, '.landing__signal');
    const setLandingActive = setupLanding(landing, reduced, signal);
    const setCountdownActive = setupCountdown(required(landing, '.countdown'), reduced, signal);
    let current: IntroRun | undefined;
    let discovery: Promise<((opener: HTMLElement) => void) | undefined> | undefined;

    trace?.('main-ready', { nativeDialog });
    if (trace) {
        video.addEventListener('playing', () => trace('video-playing', {
            file: video.currentSrc.split('/').at(-1)?.split('?')[0],
            width: video.videoWidth,
            height: video.videoHeight
        }), options);
        video.addEventListener('error', () => trace('video-error', { code: video.error?.code }), options);
        document.addEventListener('visibilitychange', () => trace('visibility', { hidden: document.hidden }), options);
    }

    watchArtwork(required(enter, '.intro__medallion'));
    watchArtwork(required(landing, '.brand__emblem'));
    watchArtwork(required(document, '.revelation__emblem'));

    replay.hidden = false;
    if (root.hasAttribute('data-intro-requested') && !reduced.matches) openIntro(false);
    delete root.dataset.introRequested;
    root.classList.remove('intro-pending');
    setLandingActive(!current);
    setCountdownActive?.(!current);
    clue.hidden = Boolean(current) || !nativeDialog;

    function warmDiscoveryFonts() {
        if (!current && !clue.hidden) void import('#lib/doomsday/fonts.ts').then(({ prepareDoomsdayFonts }) => {
            if (!signal.aborted) return prepareDoomsdayFonts();
        }).catch(() => {});
    }
    clue.addEventListener('focus', warmDiscoveryFonts, options);
    clue.addEventListener('pointerenter', event => {
        if (event.pointerType === 'mouse') warmDiscoveryFonts();
    }, options);

    clue.addEventListener('click', async () => {
        if (current || clue.hasAttribute('aria-busy')) return;
        clue.setAttribute('aria-busy', 'true');
        try {
            discovery ??= import('#lib/doomsday/controller.ts').then(({ setupDoomsday }) => signal.aborted ? undefined : setupDoomsday(doomsday, {
                signal,
                reduced,
                getMotion: () => motionLibrary(trace),
                onOpen: () => {
                    setLandingActive(false);
                    setCountdownActive?.(false);
                },
                onClose: () => {
                    setLandingActive(true);
                    setCountdownActive?.(true);
                }
            }));
            const fonts = import('#lib/doomsday/fonts.ts').then(({ doomsdayFontsReady }) => doomsdayFontsReady(signal)).catch(() => false);
            const [open, ready] = await Promise.all([discovery, fonts]);
            if (!signal.aborted && !current) {
                doomsday.toggleAttribute('data-font-fallback', !ready);
                open?.(clue);
            }
        } catch {
            discovery = undefined;
        } finally {
            clue.removeAttribute('aria-busy');
        }
    }, options);

    enter.addEventListener('click', startFilm, options);
    replay.addEventListener('click', () => openIntro(true), options);
    skip.addEventListener('click', skipIntro, options);
    intro.addEventListener('cancel', event => {
        event.preventDefault();
        skipIntro();
    }, options);
    intro.addEventListener('close', () => {
        if (current && !intro.open) finish(current);
    }, options);
    intro.addEventListener('keydown', event => {
        const spaceOutsideControl = event.key === ' ' && !(event.target instanceof Element && event.target.closest('button, a, input, select, textarea'));
        if (event.key === 'Escape' || spaceOutsideControl) {
            event.preventDefault();
            skipIntro();
        } else if (!nativeDialog && event.key === 'Tab') {
            const first = intro.dataset.stage === 'gate' ? enter : skip;
            if ((event.shiftKey && event.target === first) || (!event.shiftKey && event.target === skip)) {
                event.preventDefault();
                (event.shiftKey ? skip : first).focus();
            }
        }
    }, options);
    reduced.addEventListener('change', event => {
        if (event.matches && current) finish(current);
    }, options);

    function watchArtwork(frame: HTMLElement) {
        const image = required<HTMLImageElement>(frame, 'img');
        const failed = () => { frame.hidden = true; };

        image.addEventListener('error', failed, { once: true, signal });
        if (image.complete && !image.naturalWidth) failed();
    }

    function openIntro(replaying: boolean) {
        if (current || signal.aborted) return;
        current = { film: new AbortController(), replaying };
        setLandingActive(false);
        setCountdownActive?.(false);
        clue.hidden = true;
        intro.dataset.stage = 'gate';
        if (nativeDialog) {
            intro.showModal();
        } else {
            intro.setAttribute('data-inline-modal', '');
            intro.setAttribute('aria-modal', 'true');
            intro.setAttribute('open', '');
            landing.setAttribute('aria-hidden', 'true');
            landing.inert = true;
            enter.focus({ preventScroll: true });
        }
        trace?.('gate-opened', { replaying, nativeDialog });

        if (!replaying) {
            void motionLibrary(trace);
            return;
        }
        if (reduced.matches) enter.focus({ preventScroll: true });
        else startFilm();
    }

    function startFilm() {
        const run = current;
        if (!run || run.revealing || intro.dataset.stage !== 'gate') return;
        if (reduced.matches) {
            finish(run);
            return;
        }

        intro.dataset.stage = 'video';
        intro.dataset.entering = '';
        if (run.replaying) {
            intro.dataset.replay = '';
            gate.hidden = true;
        }
        gate.inert = true;
        media.hidden = false;
        skip.focus({ preventScroll: true });
        void motionLibrary(trace);
        trace?.('film-requested', { replaying: run.replaying });

        // Play while the browser still has the Enter or Replay gesture.
        playIntroFilm(video, media, run.film.signal).catch(error => {
            trace?.('film-error', { name: errorName(error) });
            return false;
        }).then(completed => {
            if (current !== run || run.revealing) return;
            trace?.(completed ? 'film-completed' : 'film-fallback');
            if (!completed && video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
                delete media.dataset.playing;
            }
            startReveal(run);
        });
    }

    function skipIntro() {
        if (!current) return;
        trace?.('skip-requested', { stage: intro.dataset.stage });
        if (current.revealing || reduced.matches) finish(current);
        else startReveal(current);
    }

    async function startReveal(run: IntroRun) {
        if (run.revealing) return;
        run.revealing = true;
        run.film.abort();
        let timeout: number | undefined;
        const deadline = new Promise<null>(resolve => {
            timeout = window.setTimeout(() => {
                if (current === run) trace?.('gsap-load-timeout');
                resolve(null);
            }, motionWait);
        });
        const gsap = await Promise.race([motionLibrary(trace), deadline]);
        clearTimeout(timeout);
        if (current !== run || signal.aborted) return;
        if (gsap?.plugins?.css) {
            try {
                run.motion = revealIdentity(gsap, intro, landing, () => finish(run), trace);
                trace?.('reveal-started', { engine: 'gsap' });
            } catch (error) {
                trace?.('gsap-timeline-error', { name: errorName(error) });
            }
        } else if (gsap) {
            trace?.('gsap-css-plugin-unavailable');
        }
        if (!run.motion) {
            try {
                run.motion = revealWithoutGSAP(intro, landing, () => finish(run), trace);
                trace?.('reveal-started', { engine: 'web-animations' });
            } catch (error) {
                trace?.('reveal-unavailable', { name: errorName(error) });
                finish(run);
                return;
            }
        }
        setCountdownActive?.(true, false);
        const followVisibility = () => run.motion?.setPaused(document.hidden);
        run.visibility = followVisibility;
        document.addEventListener('visibilitychange', followVisibility, options);
        followVisibility();
    }

    function finish(run: IntroRun, complete = true) {
        if (current !== run) return;
        current = undefined;
        run.film.abort();
        if (run.visibility) document.removeEventListener('visibilitychange', run.visibility);
        run.motion?.revert();
        if (nativeDialog) {
            if (intro.open) intro.close();
        } else {
            intro.removeAttribute('open');
            intro.removeAttribute('data-inline-modal');
            intro.removeAttribute('aria-modal');
            landing.removeAttribute('aria-hidden');
            landing.inert = false;
        }
        delete intro.dataset.stage;
        delete intro.dataset.handoff;
        delete intro.dataset.entering;
        delete intro.dataset.replay;
        delete media.dataset.playing;
        delete canvas.dataset.ready;
        delete poster.dataset.ready;
        poster.removeAttribute('src');
        if (video.hasAttribute('src')) {
            video.removeAttribute('src');
            video.load();
        }
        media.hidden = true;
        gate.hidden = false;
        gate.inert = false;

        if (!complete) return;

        try {
            sessionStorage.setItem(root.dataset.introKey ?? 'euphoria-teaser.intro.complete', '1');
        } catch {
            // The current visit remains usable with browser storage disabled.
        }
        setLandingActive(true);
        setCountdownActive?.(true);
        headline.focus({ preventScroll: true });
        clue.hidden = !nativeDialog;
        trace?.('landed', { replaying: run.replaying });
    }

    return () => {
        events.abort();
        if (current) finish(current, false);
        root.classList.remove('intro-pending');
        delete root.dataset.introRequested;
    };
}
