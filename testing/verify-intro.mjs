import assert from 'node:assert/strict';

const gate = '.intro[data-stage="gate"]';
const enter = '.intro__enter';
const reveal = '.intro[data-stage="reveal"]';
const landed = '.landing__replay';
const video = '.intro__video';
const noFilm = path => /\.(?:mp4|webm)(?:\?|$)/.test(path);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function trace(page, event) {
    try {
        await page.waitForFunction(
            event => window.euphoriaIntroDebug?.snapshot().events.some(entry => entry.event === event), event, { timeout: 18000 }
        );
    } catch (error) {
        const events = await page.evaluate(() => window.euphoriaIntroDebug?.snapshot().events.map(entry => entry.event)).catch(() => null);
        throw new Error(`Missing intro event "${event}" at ${page.url()} (${events?.join(', ') || 'no trace'})`, { cause: error });
    }
    return page.evaluate(event => window.euphoriaIntroDebug.snapshot().events.filter(entry => entry.event === event), event);
}

async function checkLanded(page) {
    await page.locator('.intro').waitFor({ state: 'hidden' });
    await page.locator(landed).waitFor();
    assert.equal(await page.locator(video).getAttribute('src'), null);
    assert(await page.evaluate(() => document.activeElement?.id === 'announcement'));
    assert.equal(await page.evaluate(() => sessionStorage.getItem('euphoria-teaser.intro.complete')), '1');
}

async function naturalComparison({ open, build, reference, buildPaths, fixedTime, geometry, matchGeometry, compare, measurements }) {
    const tests = await Promise.all([open(1366, 768), open(1366, 768)]);
    const urls = [reference.url, build.url];
    const motionPaths = ['assets/vendor/gsap/index.js', buildPaths.gsap];
    const pages = tests.map(test => test.page);
    try {
        await Promise.all(tests.map(async ({ page, requests }, index) => {
            await page.clock.setFixedTime(fixedTime);
            await page.addInitScript(() => {
                Object.defineProperty(navigator, 'connection', { value: { saveData: false, effectiveType: '4g' } });
                window.qaFilmEnded = 0;
                document.addEventListener('ended', event => {
                    if (event.target.matches?.('.intro__video') && event.isTrusted) window.qaFilmEnded++;
                }, true);
            });
            await page.goto(`${urls[index]}?intro-debug=1`);
            await page.locator(gate).waitFor();
            assert(!requests.some(noFilm));
            await page.reload();
            await page.locator(gate).waitFor();
            await page.locator(enter).focus();
            await page.keyboard.press('Enter');
            await page.locator(enter).evaluate(node => node.click());
            const playing = await trace(page, 'video-playing');
            assert.equal(playing[0].details.file, 'intro-screen.mp4');
            const attributes = await page.locator(video).evaluate(node => [node.muted, node.playsInline, node.controls]);
            assert.deepEqual(attributes, [true, true, false]);
            await page.locator('.intro__video').dblclick({ position: { x: 140, y: 190 }, force: true, timeout: 4000 });
            assert(await page.evaluate(() => !document.fullscreenElement && !getSelection().toString()));
            await page.locator(reveal).waitFor({ timeout: 14000 });
            assert.equal(await page.locator(reveal).getAttribute('data-handoff'), 'film');
            assert.equal(await page.evaluate(() => window.qaFilmEnded), 1);
            const ready = await trace(page, 'handoff-ready');
            assert.equal(ready[0].details.durationMs, 4260);
            await page.evaluate(async url => {
                const { gsap } = await import(url);
                const timeline = gsap.globalTimeline.getChildren(false, false, true)
                    .find(tween => tween.labels?.['hero-settle'] === 1.94);
                if (!timeline) throw new Error('Cinematic timeline was not registered');
                window.qaStoryboard = timeline.pause();
            }, new URL(motionPaths[index], urls[index]).href);
        }));
        for (const [time, name] of [[.86, 'emblem'], [1.76, 'reflection'], [2.25, 'settling'], [3.12, 'at-rest']]) {
            await Promise.all(pages.map(page => page.evaluate(time => {
                window.qaStoryboard.seek(time, false);
            }, time)));
            const selectors = ['.brand', '.brand__emblem', '.announcement h1', '.countdown'];
            matchGeometry(...await Promise.all(pages.map(page => geometry(page, selectors))));
            await compare(...await Promise.all(pages.map(page => page.screenshot())), `handoff-${name}-1366x768.jpg`, .015);
        }
        await Promise.all(pages.map(async page => {
            await page.evaluate(() => {
                Object.defineProperty(document, 'hidden', { value: true, configurable: true });
                document.dispatchEvent(new Event('visibilitychange'));
            });
            assert(await page.evaluate(() => window.qaStoryboard.paused()));
            await page.evaluate(() => {
                Object.defineProperty(document, 'hidden', { value: false, configurable: true });
                document.dispatchEvent(new Event('visibilitychange'));
            });
            assert(!await page.evaluate(() => window.qaStoryboard.paused()));
            // The still-frame comparison freezes Date, which GSAP uses for its ticker.
            await page.evaluate(() => { window.qaStoryboard.seek(4.26, false); });
            await checkLanded(page);
            const cues = await trace(page, 'reveal-cue');
            assert.deepEqual(cues.map(cue => cue.details.cue),
                ['aftermath', 'darkness', 'atmosphere', 'emblem', 'reflection', 'hero-settle', 'landing', 'hero-rest', 'countdown', 'controls']);
            await page.reload();
            await page.locator(landed).waitFor();
            assert(!await page.locator(gate).count());
        }));
        measurements.desktopHandoff = { durationMs: 4260, comparedAtSeconds: [.86, 1.76, 2.25, 3.12] };
        tests.forEach(test => test.clean());
    } finally {
        await Promise.all(tests.map(test => test.context.close()));
    }
}

async function mobileReplay({ open, build, measurements }) {
    const test = await open(390, 844, { touch: true });
    const { page, context, requests } = test;
    try {
        await page.goto(`${build.url}?intro-debug=1`);
        await page.locator(gate).waitFor();
        assert(!requests.some(noFilm));
        await page.route('**/assets/video/intro-mobile.mp4', async route => {
            await wait(5200);
            await route.continue();
        }, { times: 1 });
        await page.locator(enter).tap();
        await page.waitForFunction(() => document.querySelector('video').currentTime > .15);
        const starts = await trace(page, 'video-playing');
        assert.equal(starts[0].details.file, 'intro-mobile.mp4');
        assert(await page.locator('.intro__ambient[data-ready]').isVisible());
        const phone = await page.locator('.intro__video').boundingBox();
        assert(phone.height < 844, 'Portrait film should be feathered in a strip');
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: true, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        assert(await page.locator(video).evaluate(node => node.paused));
        await page.setViewportSize({ width: 844, height: 390 });
        assert(!await page.locator('.intro__ambient').isVisible());
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: false, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await page.locator(reveal).waitFor({ timeout: 14000 });
        assert.equal(await page.locator(reveal).getAttribute('data-handoff'), 'film');
        await checkLanded(page);
        await page.locator(landed).tap();
        await page.waitForFunction(() => document.querySelector('video').currentTime > .2);
        await page.locator('.intro__skip').tap();
        await page.locator(reveal).waitFor();
        assert.equal(await page.locator(reveal).getAttribute('data-handoff'), 'held-frame');
        await page.locator('.intro__skip').press('Enter');
        await checkLanded(page);
        measurements.mobileVideo = { encode: 'intro-mobile.mp4', injectedDelayMs: 5200, rotated: true };
        test.clean();
    } finally {
        await context.close();
    }
}

async function testFallbacks({ open, build, buildPaths }) {
    async function scenario(configure, verify, options = {}) {
        const { width = 390, height = 844, ...contextOptions } = options;
        const test = await open(width, height, { touch: true, ...contextOptions });
        try {
            await configure(test);
            await test.page.goto(`${build.url}?intro-debug=1`, { waitUntil: 'commit' });
            await verify(test);
        } finally {
            await test.context.close();
        }
    }

    await scenario(async ({ page }) => {
        await page.route(new URL(buildPaths.entry, build.url).href, async route => {
            await wait(5700);
            await route.continue();
        });
    }, async ({ page }) => {
        await trace(page, 'main-module-pending-after-5s');
        await trace(page, 'main-ready');
        await page.locator('.landing__replay').waitFor();
        assert(await page.locator('#announcement').isVisible());
        assert(!await page.locator('.intro').isVisible());
        assert.equal(await page.evaluate(() => window.euphoriaIntroDebug.snapshot().events
            .filter(entry => entry.event === 'gate-opened').length), 0);
        // Recovery is final for this visit. The user can still request the intro.
        await page.locator('.landing__replay').tap();
        await page.locator('.intro[data-stage="video"]').waitFor();
        await page.keyboard.press('Escape');
        await page.locator(reveal).waitFor();
        await checkLanded(page);
    });

    await scenario(({ page }) => page.route(new URL(buildPaths.entry, build.url).href, route => route.abort()), async ({ page }) => {
        await trace(page, 'main-module-pending-after-5s');
        assert(await page.locator('#announcement').isVisible());
        assert(await page.locator('.landing__game').isVisible());
    });

    await scenario(async ({ page }) => {
        await page.route(new URL(buildPaths.gsap, build.url).href, async route => {
            await wait(2600);
            await route.continue().catch(() => {});
        });
    }, async ({ page }) => {
        await page.locator(gate).waitFor();
        await page.locator('.intro__skip').evaluate(node => node.click());
        const fallback = await trace(page, 'reveal-started');
        assert.equal(fallback[0].details.engine, 'web-animations');
        await trace(page, 'gsap-load-timeout');
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: true, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        assert(await page.locator('.brand').evaluate(node => node.getAnimations().every(a => a.playState === 'paused')));
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: false, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await checkLanded(page);
    });

    await scenario(async ({ page }) => {
        await page.route(new URL(buildPaths.gsap, build.url).href, route => route.abort());
        await page.addInitScript(() => { delete Element.prototype.animate; });
    }, async ({ page }) => {
        await page.locator(gate).waitFor();
        await page.locator('.intro__skip').tap();
        await trace(page, 'reveal-unavailable');
        await checkLanded(page);
    });

    for (const [failure, event] of [
        ['plugin', 'gsap-css-plugin-unavailable'],
        ['timeline', 'gsap-timeline-error']
    ]) {
        await scenario(() => {}, async ({ page }) => {
            await page.locator(gate).waitFor();
            await trace(page, 'gsap-ready');
            await page.evaluate(async ({ url, failure }) => {
                const { gsap } = await import(url);
                if (failure === 'plugin') delete gsap.plugins.css;
                else gsap.timeline = () => { throw new Error('QA timeline failure'); };
            }, { url: new URL(buildPaths.gsap, build.url).href, failure });
            await page.locator('.intro__skip').tap();
            await trace(page, event);
            assert.equal((await trace(page, 'reveal-started'))[0].details.engine, 'web-animations');
            await checkLanded(page);
        });
    }

    await scenario(async ({ page }) => {
        await page.addInitScript(() => {
            HTMLDialogElement.prototype.showModal = undefined;
            const canPlayType = HTMLMediaElement.prototype.canPlayType;
            HTMLMediaElement.prototype.canPlayType = function (type) {
                return type.includes('avc1') ? '' : canPlayType.call(this, type);
            };
        });
    }, async ({ page }) => {
        await page.locator('.intro[data-inline-modal]').waitFor();
        assert.equal(await page.locator('.landing').getAttribute('aria-hidden'), 'true');
        await page.locator('.intro__skip').focus();
        await page.keyboard.press('Tab');
        assert(await page.locator(enter).evaluate(node => node === document.activeElement));
        await page.keyboard.press('Shift+Tab');
        assert(await page.locator('.intro__skip').evaluate(node => node === document.activeElement));
        await page.locator(enter).focus();
        await page.keyboard.press('Space');
        assert.equal((await trace(page, 'video-playing'))[0].details.file, 'intro.webm');
        await page.keyboard.press('Escape');
        await page.locator(reveal).waitFor();
        await checkLanded(page);
        assert(!await page.locator('.landing__signal').isVisible());
        await page.locator(landed).tap();
        await page.locator('.intro[data-inline-modal]').waitFor();
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await checkLanded(page);
    });

    await scenario(({ page }) => page.addInitScript(() => {
        Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' } });
    }), async ({ page }) => {
        await page.locator(gate).waitFor();
        await page.locator(enter).click();
        assert.equal((await trace(page, 'video-playing'))[0].details.file, 'intro-mobile.mp4');
        await page.keyboard.press('Escape');
        await page.locator(reveal).waitFor();
        await page.keyboard.press('Escape');
        await checkLanded(page);
    }, { width: 1366, height: 768, touch: false });

    await scenario(async ({ page }) => {
        await page.addInitScript(() => {
            const play = HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.play = function () {
                return this.matches('.intro__video') ? Promise.reject(new DOMException('QA denied', 'NotAllowedError')) : play.call(this);
            };
        });
    }, async ({ page }) => {
        await page.locator(gate).waitFor();
        await page.locator(enter).tap();
        await page.locator(reveal).waitFor();
        assert.equal(await page.locator(reveal).getAttribute('data-handoff'), 'poster');
        await checkLanded(page);
    });

    await scenario(async ({ page }) => {
        await page.route('**/assets/video/intro-mobile.mp4', async route => {
            await wait(13200);
            await route.abort().catch(() => {});
        });
    }, async ({ page }) => {
        await page.locator(gate).waitFor();
        const started = Date.now();
        await page.locator(enter).tap();
        await page.locator(reveal).waitFor({ timeout: 15000 });
        assert(Date.now() - started >= 11950);
        assert.equal(await page.locator(reveal).getAttribute('data-handoff'), 'poster');
        await checkLanded(page);
    });

    await scenario(() => {}, async ({ page, requests }) => {
        await page.locator('#announcement').waitFor();
        assert(await page.locator('.landing__game').isVisible());
        assert(!await page.locator('.intro').isVisible());
        assert(!requests.some(noFilm));
    }, { javaScriptEnabled: false });

    await scenario(({ page }) => page.route(new URL(buildPaths.emblem, build.url).href, route => route.abort()), async ({ page }) => {
        await page.locator(gate).waitFor();
        assert(!await page.locator('.intro__medallion').isVisible());
        await page.locator('.intro__skip').tap();
        await checkLanded(page);
        assert(!await page.locator('.brand__emblem').isVisible());
        assert(await page.locator('#announcement').isVisible());
    });

    await scenario(({ page }) => page.addInitScript(() => {
        for (const key of ['getItem', 'setItem']) Storage.prototype[key] = () => { throw new DOMException('QA storage denied', 'SecurityError'); };
    }), async ({ page }) => {
        await page.locator(gate).waitFor();
        await page.locator('#intro-title').focus();
        await page.keyboard.press('Space');
        await page.locator(reveal).waitFor();
        await page.locator('.intro').waitFor({ state: 'hidden' });
        assert(await page.evaluate(() => document.activeElement.id === 'announcement'));
        await page.reload();
        await page.locator(gate).waitFor();
    });
}

export async function checkIntro(helpers) {
    if (helpers.reference) {
        await naturalComparison(helpers);
        console.log('Desktop H.264 natural end, matched 4.26 s storyboard poses, visibility pause, cleanup, and completed-session reload passed.');
    }
    await mobileReplay(helpers);
    console.log('Delayed H.264 mobile, reflected portrait film, real-time rotation, held frame, replay and second skip passed.');
    await testFallbacks(helpers);
    console.log('Late/blocked entry, late/absent GSAP, WAAPI/static exit, inline modal, WebM, rejected/stalled media, no JS and denied session storage passed.');
}
