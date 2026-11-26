import { required } from '#lib/dom.ts';

type Curve = readonly [gsap: string, css: string];
type Pose = { opacity?: number; transform?: string };
type Beat = { duration: number; values: Pose; curve: Curve };
type Track = { element: HTMLElement; at: number; from: Pose; beats: Beat[] };

const curves = {
    arrive: ['power2.out', 'cubic-bezier(.22, .61, .36, 1)'],
    blend: ['sine.inOut', 'cubic-bezier(.37, 0, .63, 1)'],
    draw: ['power2.inOut', 'cubic-bezier(.65, 0, .35, 1)'],
    lift: ['sine.out', 'cubic-bezier(.39, .575, .565, 1)'],
    gather: ['sine.in', 'cubic-bezier(.47, 0, .745, .715)']
} satisfies Record<string, Curve>;

const fade = (opacity: number): Pose => ({ opacity });
const move = (y: number, scale: number): Pose => ({ transform: `translateY(${y}px) scale(${scale})` });
const rise = (opacity: number, y: number): Pose => ({ opacity, transform: `translateY(${y}px)` });
const foil = (opacity: number, x: number): Pose => ({ opacity, transform: `translateX(${x}%)` });
const atmosphere = (opacity: number, x: number, y: number): Pose => ({
    opacity, transform: `translate(${x}%, ${y}%) rotate(-19deg)`
});
const beat = (duration: number, values: Pose, curve: Curve = curves.arrive): Beat => ({ duration, values, curve });
const track = (element: HTMLElement, at: number, from: Pose, ...beats: Beat[]): Track => ({ element, at, from, beats });

export function storyboard(intro: HTMLDialogElement, landing: HTMLElement) {
    const inside = (selector: string) => required(intro, selector);
    const outside = (selector: string) => required(landing, selector);
    const scene = inside('.intro__scene');
    const gate = inside('.intro__gate');
    const media = inside('.intro__media');
    const video = required<HTMLVideoElement>(media, 'video');
    const brand = outside('.brand');
    const emblem = required(brand, '.brand__emblem');
    const replay = outside('.landing__replay');
    const glint = required(emblem, '.brand__glint > span');
    const rect = emblem.getBoundingClientRect();
    const stage = intro.getBoundingClientRect();
    const brandRect = brand.getBoundingClientRect();
    const initialScale = 1.10;
    // Allow for the larger single emblem, including its 8px local entrance motion.
    const scaledBottom = rect.bottom + (initialScale - 1) * (rect.bottom - brandRect.top - brandRect.height * .30);
    const offset = Math.max(0, Math.min(122, stage.top + stage.height * .49 - rect.top - rect.height / 2,
        stage.bottom - scaledBottom - 8 * initialScale - 12));
    const opacity = (element: HTMLElement) => fade(Number(getComputedStyle(element).opacity));
    const mediaLevel = opacity(media);
    const gatePose = { ...opacity(gate), transform: getComputedStyle(gate).transform };
    const heldFrame = media.hasAttribute('data-playing') && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
    const source = heldFrame ? (video.ended ? 'film' : 'held-frame') : media.hidden ? 'gate' : 'poster';
    const poster = source === 'poster';
    const settle = 1.16;
    const headline = outside('.announcement h1');
    const cues = {
        aftermath: 0,
        darkness: poster ? .58 : .42,
        atmosphere: .56,
        emblem: .79,
        reflection: 1.20,
        'hero-settle': 1.94,
        landing: 3.00,
        'hero-rest': 1.94 + settle,
        countdown: 3.54,
        controls: 3.56
    };

    const tracks = [
        // Read the CSS entry values before changing the stage to preserve early skips and failures.
        track(media, 0, mediaLevel, beat(.26, poster ? fade(1) : mediaLevel)),
        track(inside('.intro__shade'), poster ? .23 : 0, fade(0), beat(.68, fade(.94), curves.blend)),
        track(scene, 0, opacity(scene), beat(.26, poster ? fade(1) : opacity(scene)),
            beat(cues.darkness - .26, poster ? fade(1) : opacity(scene)), beat(.56, fade(0), curves.blend)),
        track(gate, cues.darkness, gatePose, beat(.56, { ...gatePose, opacity: 0 }, curves.blend)),
        track(outside('.scenery__drift'), cues.atmosphere, fade(0), beat(1.42, fade(1), curves.blend)),
        track(outside('.scenery__key'), .62, atmosphere(0, -12, 3),
            beat(.82, atmosphere(.58, -2, 0), curves.lift),
            beat(1.04, atmosphere(0, 12, -3), curves.blend),
            beat(.28, atmosphere(0, 6, 12)),
            beat(.39, atmosphere(.20, 10, 14), curves.lift),
            beat(.53, atmosphere(0, 17, 17), curves.blend)),
        track(emblem, cues.emblem, { ...move(8, .984), opacity: 0 },
            beat(1.01, { ...move(0, 1), opacity: 1 }, curves.blend)),
        track(glint, cues.reflection, foil(0, -104),
            beat(.58, foil(.72, 40), curves.gather), beat(.73, foil(0, 182), curves.lift)),
        track(brand, cues['hero-settle'], move(offset, initialScale), beat(settle, move(0, 1), curves.draw)),
        track(outside('.scenery__art'), 2.69, fade(0), beat(1, fade(1), curves.blend)),
        track(headline, cues.landing, rise(0, 9), beat(.72, rise(1, 0))),
        track(required(headline, 'span'), cues.landing + .13, rise(0, 5), beat(.52, rise(1, 0))),
        track(outside('.announcement p'), cues.landing + .22, rise(0, 6), beat(.68, rise(1, 0))),
        track(outside('.countdown'), cues.countdown, rise(0, 7), beat(.69, rise(1, 0))),
        track(outside('.brand__year'), cues.controls, fade(0), beat(.52, fade(1))),
        track(outside('.landing__frame'), cues.controls + .09, fade(0), beat(.52, fade(1))),
        track(inside('.intro__skip'), cues.controls + .01, opacity(inside('.intro__skip')), beat(.25, fade(0))),
        track(replay, cues.controls + .18, fade(0), beat(.52, opacity(replay))),
        track(outside('.landing__game'), cues.controls + .23, fade(0), beat(.47, fade(1)))
    ];

    return { tracks, cues, source };
}
