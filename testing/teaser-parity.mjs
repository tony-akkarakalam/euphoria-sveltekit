import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { chromiumOptions, serveBuild, serveReference } from './fixtures.mjs';
import { checkIntro } from './verify-intro.mjs';
import { checkDiscovery } from './verify-discovery.mjs';

const base = process.env.EUPHORIA_BASE ?? '';
const appOnly = process.env.EUPHORIA_QA_APP_ONLY === '1';
const evidence = path.resolve(process.env.EUPHORIA_EVIDENCE ?? 'testing/evidence/phase-1');
const referenceDirectory = process.env.EUPHORIA_REFERENCE ?? '../test euphoria/build/site';
const matrix = [
    [320, 568, true], [320, 640, true], [360, 640, true], [375, 667, true],
    [390, 844, true], [430, 932, true], [568, 320, true], [768, 1024, true],
    [1366, 768, false], [1440, 900, false], [1920, 1080, false]
];
const fixedTime = new Date('2026-11-25T12:00:00Z');
const hidden = ['.intro', '.doomsday'];
const manifest = JSON.parse(await readFile('.svelte-kit/output/client/.vite/manifest.json', 'utf8'));
const entryKey = Object.keys(manifest).find(key => key.endsWith('/nodes/2.js'));
const clientModules = await Promise.all(Object.values(manifest).filter(entry => entry.file.endsWith('.js'))
    .map(async entry => [entry.file, await readFile(path.join('.svelte-kit/output/client', entry.file), 'utf8')]));
const [teaserPath] = clientModules.find(([, source]) => source.includes('2027-01-29T10:00:00+05:30'));
const buildPaths = {
    entry: manifest[entryKey].file,
    teaser: teaserPath,
    emblem: 'assets/images/logo-main-reference.png',
    gsap: manifest['node_modules/gsap/index.js'].file,
    discovery: manifest['src/lib/doomsday/controller.ts'].file
};

let build;
let reference;
let browser;
let compositor;
const comparisons = [];
const measurements = {};

async function open(width, height, { touch = false, reducedMotion = 'no-preference', ...overrides } = {}) {
    const context = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor: 1,
        isMobile: touch,
        hasTouch: touch,
        reducedMotion,
        timezoneId: 'America/Los_Angeles',
        ...overrides
    });
    const page = await context.newPage();
    const problems = [];
    const requests = [];
    page.on('pageerror', error => problems.push(error.message));
    page.on('console', message => {
        if (message.type() === 'error') problems.push(message.text());
    });
    page.on('request', request => requests.push(request.url()));
    page.on('response', response => {
        if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
    });
    return {
        page, context, requests, problems,
        clean() {
            assert.deepEqual(problems, []);
            assert(requests.every(url => url.startsWith(build.url) || (reference && url.startsWith(reference.url))), 'Off-origin browser request');
        }
    };
}

async function compare(original, migrated, filename, maxChanged = .005) {
    const result = await compositor.evaluate(async ({ samples }) => {
        const images = await Promise.all(samples.map(async sample => {
            const response = await fetch(`data:image/png;base64,${sample}`);
            return createImageBitmap(await response.blob());
        }));
        const [first, second] = images;
        if (first.width !== second.width || first.height !== second.height) throw new Error('Screenshot size mismatch');
        const canvas = document.createElement('canvas');
        canvas.width = first.width;
        canvas.height = first.height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        function pixels(image) {
            context.drawImage(image, 0, 0);
            return context.getImageData(0, 0, canvas.width, canvas.height).data;
        }
        const a = pixels(first);
        const b = pixels(second);
        let changed = 0;
        let absolute = 0;
        for (let offset = 0; offset < a.length; offset += 4) {
            const red = Math.abs(a[offset] - b[offset]);
            const green = Math.abs(a[offset + 1] - b[offset + 1]);
            const blue = Math.abs(a[offset + 2] - b[offset + 2]);
            if (Math.max(red, green, blue) > 18) changed++;
            absolute += red + green + blue;
        }
        const percent = changed / (canvas.width * canvas.height);
        const mean = absolute / (canvas.width * canvas.height * 3);
        const scale = Math.min(1, 800 / first.width, 730 / first.height);
        const width = Math.round(first.width * scale);
        const height = Math.round(first.height * scale);
        canvas.width = width * 2 + 12;
        canvas.height = height + 30;
        context.fillStyle = '#171b18';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.fillStyle = '#f1f3f1';
        context.font = '14px system-ui';
        context.fillText('Original production export', 8, 20);
        context.fillText('SvelteKit build', width + 20, 20);
        context.drawImage(first, 0, 30, width, height);
        context.drawImage(second, width + 12, 30, width, height);
        for (const image of images) image.close();
        return { percent, mean, jpeg: canvas.toDataURL('image/jpeg', .90).split(',')[1] };
    }, { samples: [original, migrated].map(buffer => buffer.toString('base64')) });
    await writeFile(path.join(evidence, filename), Buffer.from(result.jpeg, 'base64'));
    comparisons.push({ capture: filename, changed: result.percent, meanChannelError: result.mean });
    console.log(`${filename} · ${(result.percent * 100).toFixed(3)}% changed pixels (>18/255)`);
    assert(result.percent <= maxChanged, `${filename} differs from reference by ${(result.percent * 100).toFixed(2)}%`);
}

async function capture(page, selector) {
    await page.locator(selector).waitFor({ state: 'visible' });
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    return page.screenshot({ scale: 'css' });
}

async function geometry(page, selectors) {
    return page.evaluate(selectors => Object.fromEntries(selectors.map(selector => {
        const node = document.querySelector(selector);
        const { x, y, width, height } = node.getBoundingClientRect();
        return [selector, [x, y, width, height]];
    })), selectors);
}

function matchGeometry(first, second, tolerance = .6) {
    for (const selector of Object.keys(first)) {
        for (let i = 0; i < 4; i++) {
            assert(Math.abs(first[selector][i] - second[selector][i]) <= tolerance,
                `${selector}: original ${first[selector]} versus SvelteKit ${second[selector]}`);
        }
    }
}

async function compareLayouts() {
    for (const [width, height, touch] of matrix) {
        const testPages = await Promise.all([open(width, height, { touch }), open(width, height, { touch })]);
        const [first, second] = testPages.map(test => test.page);
        try {
            const urls = [reference.url, build.url];
            await Promise.all(testPages.map(async ({ page }, index) => {
                await page.clock.setFixedTime(fixedTime);
                await page.goto(urls[index]);
                await page.locator('.intro[data-stage="gate"]').waitFor();
                await page.evaluate(async () => {
                    await document.fonts.ready;
                    await Promise.allSettled(document.querySelector('.intro').getAnimations({ subtree: true })
                        .filter(animation => Number.isFinite(animation.effect.getComputedTiming().endTime))
                        .map(animation => animation.finished));
                });
                assert.equal(await page.locator('.intro__video').getAttribute('src'), null);
                assert(await page.locator('.intro__host').evaluate(node => document.fonts.check('14px Anton') &&
                    getComputedStyle(node).fontFamily.includes('Anton') && getComputedStyle(node).opacity === '0.09'));
            }));
            const gateGeometry = ['.intro__host', '.intro__medallion', '.intro__cue', '.intro__skip'];
            matchGeometry(...await Promise.all([first, second].map(page => geometry(page, gateGeometry))));
            await compare(...await Promise.all([first, second].map(page => capture(page, '.intro__enter'))), `gate-${width}x${height}.jpg`);

            await Promise.all([first, second].map(async page => {
                await page.emulateMedia({ reducedMotion: 'reduce' });
                await page.locator('.intro').waitFor({ state: 'hidden' });
                await page.reload();
                await page.locator('.landing__replay').waitFor();
                await page.evaluate(() => document.fonts.ready.then(() => {}));
                assert.equal(await page.locator('.brand__year').innerText(), '2027');
                assert.match(await page.locator('.landing__game').getAttribute('href'), /last-signal\.html$/);
                const layout = await page.evaluate(() => ({
                    view: [innerWidth, innerHeight],
                    root: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
                    landing: [document.querySelector('.landing').scrollWidth, document.querySelector('.landing').clientWidth]
                }));
                assert.deepEqual(layout.view, [width, height]);
                assert.deepEqual(layout.root, layout.view);
                assert.equal(layout.landing[0], layout.landing[1]);
                const controls = await geometry(page, ['.landing__game', '.landing__replay', '.landing__signal']);
                const [game, replay, signal] = Object.values(controls);
                const overlap = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
                assert(!overlap(game, replay) && !overlap(game, signal) && !overlap(replay, signal));
            }));
            const landingGeometry = ['.brand__emblem', '.announcement', '.countdown', '.landing__replay', '.landing__game', '.landing__signal'];
            matchGeometry(...await Promise.all([first, second].map(page => geometry(page, landingGeometry))));
            await compare(...await Promise.all([first, second].map(page => capture(page, '.landing'))), `landing-${width}x${height}.jpg`);
            testPages.forEach(test => test.clean());
        } finally {
            await Promise.all(testPages.map(test => test.context.close()));
        }
    }
}

async function checkDelivery() {
    const root = await fetch(build.url);
    assert.equal(root.status, 200);
    assert.match(root.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);
    assert.match(root.headers.get('content-security-policy') ?? '', /script-src 'self' 'nonce-/);
    assert.equal(root.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(root.headers.get('x-frame-options'), 'DENY');
    assert.equal(root.headers.get('referrer-policy'), 'no-referrer');
    assert.match(await root.text(), /RAJAGIRI/);
    for (const name of ['intro-screen.mp4', 'intro-mobile.mp4', 'intro.webm']) {
        const media = await fetch(new URL(`assets/video/${name}`, build.url), { headers: { Range: 'bytes=0-63' } });
        assert.equal(media.status, 206);
        assert.match(media.headers.get('content-type') ?? '', /^video\//);
        assert.match(media.headers.get('content-range') ?? '', /^bytes 0-63\//);
        assert.equal((await media.arrayBuffer()).byteLength, 64);
    }
    for (const name of ['api/index.php', '.last-signal-data/state.json', 'MIGRATION_AUDIT.md']) {
        assert.equal((await fetch(new URL(name, build.url))).status, 404);
    }
    const reduced = await open(390, 844, { touch: true, reducedMotion: 'reduce' });
    try {
        await reduced.page.goto(build.url);
        await reduced.page.locator('.landing__signal').waitFor();
        await reduced.page.evaluate(() => document.fonts.ready.then(() => {}));
        const paths = reduced.requests.map(url => new URL(url).pathname);
        measurements.reducedMotionResources = await reduced.page.evaluate(() => performance.getEntriesByType('resource')
            .map(entry => ({ file: new URL(entry.name).pathname, initiator: entry.initiatorType, transferred: entry.transferSize, decoded: entry.decodedBodySize })));
        const logos = paths.filter(file => file.endsWith(buildPaths.emblem));
        assert.equal(new Set(logos).size, 1, `Unexpected emblem URLs ${logos.join(', ')}`);
        assert.equal(measurements.reducedMotionResources.filter(entry => entry.file.endsWith(buildPaths.emblem) && entry.transferred > 0).length,
            1, 'Only one emblem response should transfer bytes. The mask may reuse the HTTP cache.');
        assert.equal(paths.filter(file => file.endsWith('.css')).length, 1);
        for (const file of [buildPaths.gsap, buildPaths.discovery, 'intro-mobile.mp4', 'intro-screen.mp4', 'intro.webm', 'poster.jpg']) {
            assert(!paths.some(pathname => pathname.endsWith(file)), `Unexpected initial request ${file}`);
        }
        for (const selector of hidden) assert(!await reduced.page.locator(selector).isVisible());
        reduced.clean();
    } finally {
        await reduced.context.close();
    }
    console.log('Production HTML/CSP, no private paths, three byte-range responses, one CSS and one emblem transfer, and reduced-motion lazy loading passed.');
}

await mkdir(evidence, { recursive: true });
try {
    build = await serveBuild(base);
    if (!appOnly) reference = await serveReference(referenceDirectory);
    browser = await chromium.launch(chromiumOptions());
    compositor = await browser.newPage();
    console.log(`Chromium ${browser.version()} · ${reference ? 'build and read-only reference' : 'build only'} over loopback`);
    if (process.env.EUPHORIA_QA !== 'layout') await checkDelivery();
    const helpers = { open, build, reference, buildPaths, compare, capture, matchGeometry, geometry, fixedTime, measurements };
    if (reference && (!process.env.EUPHORIA_QA || process.env.EUPHORIA_QA === 'layout')) await compareLayouts();
    if (!process.env.EUPHORIA_QA || process.env.EUPHORIA_QA === 'intro') await checkIntro(helpers);
    if (!process.env.EUPHORIA_QA || process.env.EUPHORIA_QA === 'discovery') await checkDiscovery(helpers);
    console.log('Selected teaser parity checks passed.');
} finally {
    await writeFile(path.join(evidence, 'results.json'), JSON.stringify({ comparisons, measurements }, null, 2) + '\n');
    await browser?.close();
    await reference?.close();
    await build?.close();
}
