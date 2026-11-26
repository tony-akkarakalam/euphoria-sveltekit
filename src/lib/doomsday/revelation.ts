import { required } from '#lib/dom.ts';
import type { MotionLibrary } from '#lib/intro/motion.ts';

export function playRevelation(gsap: MotionLibrary, panel: HTMLElement) {
    const light = required(panel, '.revelation__light');
    const emblem = required(panel, '.revelation__emblem');
    const emblemGlint = required(emblem, '.brand__glint > span');
    const first = required(panel, '.revelation__first');
    const seam = required(panel, '.revelation__seam');
    const second = required(panel, '.revelation__second');
    const actions = required(panel, '.revelation__actions');

    gsap.timeline({ defaults: { ease: 'power2.out' } })
        .addLabel('firstLine', 1.16)
        .addLabel('secondLine', 2.86)
        .addLabel('reflection', 3.69)
        .from(light, { opacity: 0, duration: 1.55, ease: 'sine.inOut' }, 0)
        .from(emblem, { opacity: 0, y: 8, scale: .974, duration: 1.11 }, .26)
        .from(first, { opacity: 0, y: 9, duration: .73 }, 'firstLine')
        .from(seam, { opacity: 0, scaleX: .25, duration: .75, ease: 'sine.inOut' }, 'firstLine+=.42')
        .from(second, { opacity: 0, y: 12, duration: .88 }, 'secondLine')
        .fromTo(emblemGlint, { xPercent: -112, opacity: 0 }, { xPercent: 34, opacity: .76, duration: .5, ease: 'sine.in' }, 'reflection')
        .to(emblemGlint, { xPercent: 180, opacity: 0, duration: .64, ease: 'sine.out' }, 'reflection+=.5')
        .from(actions, { autoAlpha: 0, y: 4, duration: .6 }, 'reflection+=.46');
}
