import { errorName, type Trace } from './diagnostics';
import { storyboard } from './storyboard';

export type MotionLibrary = typeof import('gsap').gsap;
export type RevealMotion = { setPaused(paused: boolean): void; revert(): void };

let library: Promise<MotionLibrary | null> | undefined;

export function motionLibrary(trace?: Trace): Promise<MotionLibrary | null> {
    library ??= import('gsap').then(({ gsap }) => {
        trace?.('gsap-ready', { version: gsap.version, cssPlugin: Boolean(gsap.plugins.css) });
        return gsap;
    }).catch(error => {
        trace?.('gsap-load-error', { name: errorName(error) });
        library = undefined;
        return null;
    });
    return library;
}

function prepare(intro: HTMLDialogElement, plan: ReturnType<typeof storyboard>) {
    intro.dataset.handoff = plan.source;
    intro.dataset.stage = 'reveal';
}

export function revealIdentity(gsap: MotionLibrary, intro: HTMLDialogElement, landing: HTMLElement, finish: () => void, trace?: Trace): RevealMotion {
    const plan = storyboard(intro, landing);
    let timeline: gsap.core.Timeline | undefined;
    let failure: unknown;
    const context = gsap.context(() => {
        try {
            const animationTimeline = gsap.timeline({ paused: true, onComplete: finish });
            timeline = animationTimeline;
            for (const animation of plan.tracks) {
                let { at, from } = animation;
                gsap.set(animation.element, from);
                for (const { duration, values, curve } of animation.beats) {
                    animationTimeline.fromTo(animation.element, from, {
                        ...values, duration, ease: curve[0], immediateRender: false
                    }, at);
                    at += duration;
                    from = values;
                }
            }
            for (const [name, time] of Object.entries(plan.cues)) animationTimeline.addLabel(name, time);
            if (trace) {
                const labels = Object.entries(plan.cues);
                let next = 0;
                animationTimeline.eventCallback('onUpdate', () => {
                    while (next < labels.length && animationTimeline.time() >= labels[next][1]) {
                        trace('reveal-cue', { cue: labels[next++][0], progress: animationTimeline.progress() });
                    }
                });
            }
        } catch (error) {
            failure = error;
        }
    });

    if (!timeline || failure) {
        context.revert();
        throw failure ?? new Error('GSAP did not create the intro timeline');
    }
    const readyTimeline = timeline;
    prepare(intro, plan);
    trace?.('handoff-ready', { source: plan.source, durationMs: Math.round(readyTimeline.duration() * 1000) });
    return {
        setPaused: paused => readyTimeline.paused(paused),
        revert: () => context.revert()
    };
}

export function revealWithoutGSAP(intro: HTMLDialogElement, landing: HTMLElement, finish: () => void, trace?: Trace): RevealMotion {
    const plan = storyboard(intro, landing);
    const animations: Animation[] = [];

    function revert() {
        for (const animation of animations) {
            animation.onfinish = null;
            animation.cancel();
        }
    }

    try {
        let end = 0;
        let last: Animation | undefined;
        for (const { element, at, from, beats } of plan.tracks) {
            const duration = beats.reduce((sum, beat) => sum + beat.duration, 0);
            let elapsed = 0;
            const frames = [{ ...from, offset: 0, easing: beats[0].curve[1] }];
            for (const [index, beat] of beats.entries()) {
                elapsed += beat.duration;
                frames.push({ ...beat.values, offset: elapsed / duration, easing: beats[index + 1]?.curve[1] ?? 'linear' });
            }
            const animation = element.animate(frames, { delay: at * 1000, duration: duration * 1000, fill: 'both' });
            animations.push(animation);
            animation.pause();
            if (at + duration > end) {
                end = at + duration;
                last = animation;
            }
        }
        if (!last) throw new Error('The intro reveal has no animation tracks');
        last.onfinish = finish;
        prepare(intro, plan);
        trace?.('fallback-timeline-ready', { source: plan.source, durationMs: Math.round(end * 1000) });
    } catch (error) {
        revert();
        throw error;
    }

    return {
        setPaused(paused) {
            for (const animation of animations) {
                if (paused && animation.playState === 'running') animation.pause();
                if (!paused && animation.playState === 'paused') animation.play();
            }
        },
        revert
    };
}
