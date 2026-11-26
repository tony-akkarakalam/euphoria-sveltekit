import { asset } from '$app/paths';
import { required } from '#lib/dom.ts';

type Connection = { saveData?: boolean; effectiveType?: string };

const frameWait = 12000;
const desktopFilm = { file: 'assets/video/intro-screen.mp4', codec: 'avc1.640028' } as const;
const mobileFilm = { file: 'assets/video/intro-mobile.mp4', codec: 'avc1.64001f' } as const;

function filmSource(video: HTMLVideoElement) {
    const compact = matchMedia('(max-width: 899px)').matches;
    const network = (navigator as Navigator & { connection?: Connection }).connection;
    const saveBandwidth = network?.saveData || ['slow-2g', '2g', '3g'].includes(network?.effectiveType ?? '');
    const mp4 = compact || saveBandwidth ? [mobileFilm, desktopFilm] : [desktopFilm, mobileFilm];
    const supported = mp4.find(({ codec }) => video.canPlayType(`video/mp4; codecs="${codec}"`));
    return asset(supported?.file ?? 'assets/video/intro.webm');
}

function presentVideo(video: HTMLVideoElement, canvas: HTMLCanvasElement, signal: AbortSignal, presentFirstFrame: () => void) {
    const portrait = matchMedia('(max-width: 899px) and (orientation: portrait)');
    const useVideoFrames = typeof video.requestVideoFrameCallback === 'function'
        && typeof video.cancelVideoFrameCallback === 'function';
    const queue = useVideoFrames ? video.requestVideoFrameCallback.bind(video) : window.requestAnimationFrame.bind(window);
    const cancel = useVideoFrames ? video.cancelVideoFrameCallback.bind(video) : window.cancelAnimationFrame.bind(window);
    let context: CanvasRenderingContext2D | null | undefined;
    let frame: number | null = null;
    let last = -Infinity;
    let presented = false;

    function stopFrame() {
        if (frame !== null) {
            cancel(frame);
            frame = null;
        }
    }

    function sync() {
        const needsFrame = !presented || (portrait.matches && context !== null);
        if (needsFrame && !document.hidden && !video.paused && !video.ended) {
            if (frame === null) frame = queue(draw);
        } else stopFrame();
    }

    function draw(now: number) {
        frame = null;
        if (signal.aborted || document.hidden || video.paused || video.ended) return;
        if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            // Publish the portrait backdrop in the same frame as the visible film.
            // After that, reuse the decoder at the original 12 fps sample rate.
            if (portrait.matches && now - last >= 84) {
                if (context === undefined) context = canvas.getContext('2d', { alpha: false });
                if (context) {
                    context.drawImage(video, 0, 0, canvas.width, canvas.height);
                    if (!canvas.hasAttribute('data-ready')) canvas.dataset.ready = '';
                    last = now;
                }
            }
            if (!presented) {
                presented = true;
                presentFirstFrame();
            }
        }
        sync();
    }

    video.addEventListener('playing', sync, { signal });
    video.addEventListener('pause', sync, { signal });
    document.addEventListener('visibilitychange', sync, { signal });
    portrait.addEventListener('change', sync, { signal });
    signal.addEventListener('abort', stopFrame, { once: true });
}

export function playIntroFilm(video: HTMLVideoElement, media: HTMLElement, signal: AbortSignal): Promise<boolean> {
    const canvas = required<HTMLCanvasElement>(media, 'canvas');
    const poster = required<HTMLImageElement>(media, '.intro__poster');
    const mediaEvents = new AbortController();
    const options = { signal: mediaEvents.signal };
    let timeout: number | undefined;
    let attempt = 0;

    return new Promise<boolean>(resolve => {
        function finish(completed: boolean) {
            if (mediaEvents.signal.aborted) return;
            clearTimeout(timeout);
            mediaEvents.abort();
            signal.removeEventListener('abort', skip);
            video.pause();
            resolve(completed);
        }

        function skip() { finish(false); }

        function waitForFrame() {
            clearTimeout(timeout);
            if (!document.hidden) timeout = window.setTimeout(skip, frameWait);
        }

        function syncPlayback() {
            const current = ++attempt;
            if (document.hidden) {
                clearTimeout(timeout);
                video.pause();
                return;
            }
            waitForFrame();
            video.play()?.catch(() => {
                if (current === attempt && !mediaEvents.signal.aborted) skip();
            });
        }

        video.addEventListener('playing', () => {
            if (media.hasAttribute('data-playing')) clearTimeout(timeout);
        }, options);
        video.addEventListener('waiting', waitForFrame, options);
        video.addEventListener('ended', () => finish(true), options);
        video.addEventListener('error', skip, options);
        document.addEventListener('visibilitychange', syncPlayback, options);
        signal.addEventListener('abort', skip, { once: true });
        presentVideo(video, canvas, mediaEvents.signal, () => {
            media.dataset.playing = '';
            clearTimeout(timeout);
        });

        function showPoster() {
            if (!mediaEvents.signal.aborted && !media.hasAttribute('data-playing')) poster.dataset.ready = '';
        }

        video.muted = true;
        video.defaultMuted = true;
        if (typeof poster.decode !== 'function') poster.addEventListener('load', showPoster, { ...options, once: true });
        poster.src = asset('assets/video/poster.jpg');
        if (typeof poster.decode === 'function') void poster.decode().then(showPoster, () => {});
        video.src = filmSource(video);
        syncPlayback();
    });
}
