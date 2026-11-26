import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { chromiumOptions, serveBuild, serveReference } from './fixtures.mjs';

const baseline = process.argv.includes('--baseline');
const evidence = path.resolve(process.env.EUPHORIA_STABILITY_EVIDENCE ?? 'testing/evidence/phase-1.1', baseline ? 'before' : 'after');
const scratch = path.resolve('.local/browser-tmp');
// Use workspace-local browser scratch space. Capture the actual fallback before fonts finish.
await mkdir(scratch, { recursive: true });
await mkdir(evidence, { recursive: true });
process.env.TMP = process.env.TEMP = scratch;
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = '1';
const manifest = JSON.parse(await readFile('.svelte-kit/output/client/.vite/manifest.json', 'utf8'));
const entry = Object.values(manifest).find(({ name }) => name === 'nodes/2').file;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const records = {};

async function observe(page) {
    return page.evaluate(() => {
        function getBox(node) {
            const { x, y, width, height } = node.getBoundingClientRect();
            return [x, y, width, height].map(n => Math.round(n * 10) / 10);
        }
        const intro = document.querySelector('.intro');
        const logo = intro.querySelector('.intro__medallion img');
        const host = intro.querySelector('.intro__host');
        const video = intro.querySelector('video');
        const media = intro.querySelector('.intro__media');
        const landing = document.querySelector('.landing');
        return {
            ms: Math.round(performance.now()),
            stage: intro.dataset.stage ?? null,
            handoff: intro.dataset.handoff ?? null,
            pending: document.documentElement.classList.contains('intro-pending'),
            open: intro.open,
            landing: getComputedStyle(landing).visibility,
            logo: { opacity: +getComputedStyle(logo).opacity, complete: logo.complete, size: getBox(logo) },
            host: { ready: document.fonts.check('16px Anton'), size: getBox(host) },
            skip: getBox(intro.querySelector('.intro__skip')),
            teaserFaces: [...document.fonts].filter(face => face.family.includes('Teaser') && face.status === 'loaded')
                .map(face => face.family.replaceAll('"', '')),
            heading: getBox(landing.querySelector('h1')),
            countdown: getBox(landing.querySelector('.countdown')),
            media: {
                videoOpacity: +getComputedStyle(video).opacity,
                mediaOpacity: +getComputedStyle(media).opacity,
                fallback: +getComputedStyle(media.querySelector('.intro__poster') ?? media).opacity,
                frame: video.readyState, time: video.currentTime,
                videoSize: getBox(video), ambient: media.querySelector('canvas').hasAttribute('data-ready')
            },
            layoutShift: window.qaLayoutShift,
            paint: performance.getEntriesByType('paint').map(({ name, startTime }) => [name, Math.round(startTime)]),
            trace: window.euphoriaIntroDebug?.snapshot().events.map(({ event }) => event) ?? []
        };
    });
}

function stopRoute(page, pattern) {
    let unblock;
    const ready = new Promise(resolve => { unblock = resolve; });
    return page.route(pattern, async route => {
        await ready;
        await route.continue().catch(() => {});
    }).then(() => unblock);
}

async function capture(page, name) {
    await page.screenshot({ path: path.join(evidence, name + '.jpg'), quality: 88, type: 'jpeg' });
}

function traceEvent(page, name) {
    return page.waitForFunction(event => window.euphoriaIntroDebug?.snapshot().events.some(entry => entry.event === event),
        name, { timeout: 18000 });
}

async function finishWithSkip(page) {
    await page.locator('.intro[data-stage="gate"]').waitFor();
    await page.locator('.intro__skip').evaluate(node => node.click());
    await page.locator('.intro[data-stage="reveal"]').waitFor();
    await page.locator('.intro__skip').evaluate(node => node.click());
    await page.locator('.intro').waitFor({ state: 'hidden' });
}

async function scenario(browser, site, name, task, { mobile = false, reducedMotion = 'no-preference', allowErrors = false } = {}) {
    const context = await browser.newContext({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 },
        hasTouch: mobile, isMobile: mobile, reducedMotion
    });
    const page = await context.newPage();
    const errors = [];
    const requests = [];
    page.on('console', entry => { if (entry.type() === 'error') errors.push(entry.text()); });
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.status() >= 400) errors.push(response.status() + ' ' + response.url()); });
    page.on('requestfailed', request => {
        if (request.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(request.failure()?.errorText + ' ' + request.url());
    });
    page.on('request', request => requests.push(new URL(request.url()).pathname));
    try {
        await page.addInitScript(() => {
            window.qaLayoutShift = [];
            new PerformanceObserver(list => {
                for (const entry of list.getEntries()) {
                    if (entry.hadRecentInput) continue;
                    const sources = entry.sources.map(({ node }) => {
                        const element = node instanceof Element ? node : node?.parentElement;
                        return element?.classList[0] ?? element?.localName ?? null;
                    });
                    window.qaLayoutShift.push([Math.round(entry.startTime), entry.value, sources]);
                }
            }).observe({ type: 'layout-shift', buffered: true });
        });
        const open = () => page.goto(site.url + '?intro-debug=1', { waitUntil: 'commit' });
        const key = site.label + '-' + name;
        records[key] = { ...await task({ page, context, open, key, requests }), errors, requests };
        if (!allowErrors) assert.deepEqual(errors, [], key);
        console.log(key, 'completed');
    } finally {
        await context.close();
    }
}

async function run(browser, site) {
    const verify = !baseline && site.label === 'svelte';

    await scenario(browser, site, 'delayed-boot', async ({ page, open, key, requests }) => {
        const release = await stopRoute(page, url => /(?:\/intro-boot|\/js\/boot)\.js$/.test(url.pathname));
        await open();
        await wait(1250);
        const before = await page.evaluate(() => ({
            introExists: Boolean(document.querySelector('.intro')),
            paints: performance.getEntriesByType('paint').map(entry => entry.name)
        }));
        // Chrome has no content frame to capture if the parser is still blocked.
        if (before.introExists) await capture(page, key);
        release();
        await traceEvent(page, 'main-ready');
        if (verify) {
            assert(before.introExists);
            assert(before.paints.includes('first-contentful-paint'));
            assert(!requests.some(url => url.endsWith('/intro-boot.js')));
        }
        return { before, ready: await observe(page) };
    });

    if (process.argv.includes('--boot-only')) return;

    await scenario(browser, site, 'refresh-navigation', async ({ page, context, open }) => {
        await open();
        await finishWithSkip(page);
        const first = await observe(page);
        await page.reload();
        await traceEvent(page, 'main-ready');
        const refresh = await observe(page);
        const network = await context.newCDPSession(page);
        await network.send('Network.enable');
        await network.send('Network.setCacheDisabled', { cacheDisabled: true });
        await Promise.all([page.waitForEvent('domcontentloaded'), network.send('Page.reload', { ignoreCache: true })]);
        await traceEvent(page, 'main-ready');
        const hard = await observe(page);
        await page.goto(site.url + '?intro-debug=1&visit=2');
        await page.goBack();
        await traceEvent(page, 'main-ready');
        const back = await observe(page);
        for (const sample of [first, refresh, hard, back]) {
            assert.equal(sample.landing, 'visible');
            assert(!sample.open);
        }
        for (const sample of [refresh, hard, back]) assert(!sample.trace.includes('gate-opened'));
        return { first, refresh, hard, back };
    });

    for (const [name, guard, mobile] of [['hydration', false, false], ['guard', true, true]]) {
        await scenario(browser, site, name, async ({ page, open, key }) => {
            const release = await stopRoute(page, url => site.entry.test(url.pathname));
            await open();
            await traceEvent(page, 'gate-requested');
            await page.locator('.intro__medallion img').evaluate(image => image.decode());
            await page.locator('.intro').waitFor({ state: 'visible' });
            if (guard) await traceEvent(page, 'main-module-pending-after-5s');
            else await wait(1050);
            const before = await observe(page);
            await capture(page, key + '-pre-module');
            // Sample on the frame the late module mounts so the exposure reset is measurable.
            const boundary = page.evaluate(() => new Promise(resolve => {
                function read() {
                    const intro = document.querySelector('.intro');
                    const events = window.euphoriaIntroDebug.snapshot().events;
                    if (events.some(({ event }) => event === 'main-ready')) {
                        resolve({
                            stage: intro.dataset.stage ?? null,
                            open: intro.open,
                            logoOpacity: +getComputedStyle(intro.querySelector('.intro__medallion img')).opacity,
                            landing: getComputedStyle(document.querySelector('.landing')).visibility
                        });
                    } else requestAnimationFrame(read);
                }
                requestAnimationFrame(read);
            }));
            release();
            const onMount = await boundary;
            await capture(page, key + '-post-module');
            const after = await observe(page);
            if (verify && guard) {
                assert.equal(before.landing, 'visible');
                assert.equal(onMount.landing, 'visible');
                assert(!onMount.open);
                await page.locator('.landing__replay').waitFor();
            }
            if (verify && !guard) {
                assert(onMount.open);
                assert(Math.abs(before.logo.opacity - onMount.logoOpacity) < .05, 'The gate exposure must not restart at hydration');
            }
            return { before, onMount, after };
        }, { mobile });
    }

    await scenario(browser, site, 'slow-network', async ({ page, context, open, key }) => {
        const network = await context.newCDPSession(page);
        await network.send('Network.enable');
        await network.send('Network.setCacheDisabled', { cacheDisabled: true });
        await network.send('Network.emulateNetworkConditions', {
            offline: false, latency: 180, downloadThroughput: 90_000, uploadThroughput: 40_000, connectionType: 'cellular3g'
        });
        await open();
        await traceEvent(page, 'main-ready');
        const ready = await observe(page);
        await page.locator('.intro__medallion img').evaluate(image => image.decode());
        await capture(page, key);
        const decoded = await observe(page);
        if (verify) assert.deepEqual(decoded.logo.size, ready.logo.size, 'The emblem reserves its final geometry before decoding');
        return { ready, decoded };
    }, { mobile: true });

    await scenario(browser, site, 'delayed-font', async ({ page, open, key, requests }) => {
        const release = await stopRoute(page, url => /(?:anton|jetbrains-mono).*\.woff2$/.test(url.pathname));
        await open();
        await page.locator('.intro[data-stage="gate"]').waitFor();
        await page.locator('.intro__medallion img').evaluate(image => image.decode());
        await wait(940);
        const before = await observe(page);
        await capture(page, key + '-before');
        release();
        await page.evaluate(() => document.fonts.ready.then(() => {}));
        const after = await observe(page);
        await capture(page, key + '-after');
        if (verify) {
            assert(before.host.ready, 'The watermark must have its authored face before any standalone font response');
            assert.deepEqual(after.host.size, before.host.size, 'A delayed font must not resize the watermark');
            assert(Math.abs(before.host.size[2] - 1280.6) < .6, 'The bundled glyphs keep the original desktop width');
            assert(!requests.some(url => url.endsWith('.woff2')), 'The gate must not fetch standalone fonts');
            assert(before.teaserFaces.includes('JetBrains Mono Teaser'));
            assert.deepEqual(after.skip, before.skip, 'A delayed font must not resize Skip');
        }
        return { before, after };
    });

    await scenario(browser, site, 'delayed-landing-font', async ({ page, open, key, requests }) => {
        const release = await stopRoute(page, url => /(?:big-shoulders|hanken-grotesk|jetbrains-mono).*\.woff2$/.test(url.pathname));
        await open();
        await traceEvent(page, 'main-ready');
        await page.locator('.landing__replay').waitFor();
        await page.locator('.brand__emblem img').evaluate(image => image.decode());
        const before = await observe(page);
        await capture(page, key + '-before');
        release();
        await page.evaluate(() => document.fonts.ready.then(() => {}));
        const after = await observe(page);
        await capture(page, key + '-after');
        if (verify) {
            assert.deepEqual(before.teaserFaces.sort(), ['Big Shoulders Display Teaser', 'Hanken Grotesk Teaser', 'JetBrains Mono Teaser']);
            assert(!requests.some(url => url.endsWith('.woff2')), 'The landing must not fetch standalone fonts');
            assert.deepEqual(after.heading, before.heading);
            assert.deepEqual(after.countdown, before.countdown);
        }
        return { before, after };
    }, { mobile: true, reducedMotion: 'reduce' });

    await scenario(browser, site, 'delayed-film', async ({ page, open, key, requests }) => {
        const loadVideo = await stopRoute(page, url => /\.(?:mp4|webm)$/.test(url.pathname));
        const loadPoster = await stopRoute(page, url => url.pathname.endsWith('/poster.jpg'));
        await open();
        await page.locator('.intro[data-stage="gate"]').waitFor();
        assert(!requests.some(url => /\.(?:mp4|webm)$/.test(url)));
        await page.locator('.intro__enter').tap();
        await wait(1000);
        const pending = await observe(page);
        assert.equal(pending.media.videoOpacity, 0);
        await capture(page, key + '-waiting');
        loadPoster();
        await page.waitForFunction(() => performance.getEntriesByType('resource').some(entry => entry.name.endsWith('/poster.jpg')));
        if (verify) await page.locator('.intro__poster[data-ready]').waitFor({ state: 'attached' });
        // Sample just after the poster response, before its first fully opaque paint.
        const posterArrival = await observe(page);
        if (verify) assert(posterArrival.media.fallback < 1, 'A decoded late poster must join the transition continuously');
        await capture(page, key + '-poster');
        loadVideo();
        await page.waitForFunction(() => document.querySelector('.intro__media').hasAttribute('data-playing'));
        const started = await observe(page);
        if (verify) assert(started.media.ambient, 'The portrait backdrop must be ready on the first published frame');
        await page.waitForFunction(() => document.querySelector('.intro__ambient').hasAttribute('data-ready'));
        await page.waitForFunction(() => document.querySelector('video').currentTime > .2);
        const playing = await observe(page);
        assert.deepEqual(playing.media.videoSize, pending.media.videoSize);
        await page.locator('.intro__skip').tap();
        await page.locator('.intro[data-stage="reveal"]').waitFor();
        const handoff = await observe(page);
        assert.equal(handoff.handoff, 'held-frame');
        await page.locator('.intro__skip').evaluate(node => node.click());
        await page.locator('.intro').waitFor({ state: 'hidden' });
        const landed = await observe(page);
        assert.equal(landed.trace.filter(event => event === 'reveal-started').length, 1);
        assert.equal(landed.trace.filter(event => event === 'landed').length, 1);
        return { pending, posterArrival, started, playing, handoff, landed };
    }, { mobile: true });

    if (verify) await scenario(browser, site, 'late-poster-raf-fallback', async ({ page, open, key }) => {
        await page.addInitScript(() => {
            HTMLVideoElement.prototype.requestVideoFrameCallback = undefined;
            HTMLVideoElement.prototype.cancelVideoFrameCallback = undefined;
        });
        const releasePoster = await stopRoute(page, url => url.pathname.endsWith('/poster.jpg'));
        await open();
        await page.locator('.intro[data-stage="gate"]').waitFor();
        await page.locator('.intro__enter').tap();
        await page.locator('.intro__media[data-playing] canvas[data-ready]').waitFor({ state: 'attached' });
        releasePoster();
        await page.waitForFunction(() => document.querySelector('.intro__poster').naturalWidth > 0);
        await page.locator('.intro__poster').evaluate(image => image.decode());
        const ready = await observe(page);
        assert.equal(ready.media.fallback, 0);
        assert.equal(ready.media.videoOpacity, 1);
        await capture(page, key);
        return { ready };
    }, { mobile: true });

    await scenario(browser, site, 'reduced-motion', async ({ page, open, requests }) => {
        await open();
        await traceEvent(page, 'main-ready');
        const ready = await observe(page);
        assert.equal(ready.landing, 'visible');
        assert(!ready.open);
        assert(!requests.some(url => /\.(?:mp4|webm)$/.test(url)));
        return { ready };
    }, { mobile: true, reducedMotion: 'reduce' });
}

const app = await serveBuild('');
const reference = process.env.EUPHORIA_QA_APP_ONLY === '1' ? null : await serveReference('../test euphoria/build/site');
let browser;
try {
    browser = await chromium.launch(chromiumOptions());
    console.log('Chromium', browser.version(), baseline ? 'baseline' : 'stability verification');
    await run(browser, { ...app, label: 'svelte', entry: new RegExp(entry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') });
    if (reference) await run(browser, { ...reference, label: 'reference', entry: /\/js\/main\.js$/ });
} finally {
    const name = process.argv.includes('--boot-only') ? 'boot-results.json' : 'results.json';
    await writeFile(path.join(evidence, name), JSON.stringify(records, null, 2) + '\n');
    await browser?.close();
    await reference?.close();
    await app.close();
}
