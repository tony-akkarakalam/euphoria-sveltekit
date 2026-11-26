import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { chromiumOptions, serveBuild } from './fixtures.mjs';

const base = process.env.EUPHORIA_BASE ?? '';
const existingUrl = process.env.EUPHORIA_ASSET_TEST_URL;
const app = existingUrl ? { url: existingUrl, close() {} } : await serveBuild(base);
const endpoint = new URL(app.url);
const evidence = process.env.EUPHORIA_ASSET_EVIDENCE ?? 'testing/evidence/asset-paths';
const assetDirectory = 'static/assets';
const mime = {
    '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
    '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webm': 'video/webm'
};
const logo = '/assets/images/logo-main-reference.png';
const favicon = '/assets/images/favicon.png';
const fullFonts = ['Big Shoulders Display', 'Hanken Grotesk', 'JetBrains Mono'];
const results = { base, mode: existingUrl ? 'development' : 'production', files: [], browsers: [] };
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
let browser;

function publicPath(value, relativeTo = app.url) {
    const url = new URL(value, relativeTo);
    assert.equal(url.origin, endpoint.origin, url.href);
    assert(url.pathname.startsWith(`${base}/assets/`), url.pathname);
    return url.pathname;
}

function cssImage(value, relativeTo) {
    const match = /url\(["']?([^"')]+)["']?\)/.exec(value);
    assert(match, `Missing image in ${value}`);
    return publicPath(match[1], relativeTo);
}

async function imagePath(locator) {
    const src = await locator.evaluate(async image => {
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight) throw new Error('The image did not decode');
        return image.currentSrc;
    });
    return publicPath(src);
}

try {
    assert.equal(endpoint.pathname, `${base}/`);
    await mkdir(evidence, { recursive: true });
    for (const file of await readdir(assetDirectory, { recursive: true })) {
        const type = mime[path.extname(file)];
        if (!type) continue;
        const publicName = `assets/${file.split(path.sep).join('/')}`;
        const response = await fetch(new URL(publicName, endpoint));
        assert.equal(response.status, 200, publicName);
        assert.equal(response.headers.get('content-type')?.split(';')[0], type, publicName);
        const bytes = Buffer.from(await response.arrayBuffer());
        assert.equal(sha256(bytes), sha256(await readFile(path.join(assetDirectory, file))), publicName);
        results.files.push({ path: publicPath(publicName), bytes: bytes.length, type });
    }
    assert(results.files.length > 0, 'Expected public visual assets');

    browser = await chromium.launch(chromiumOptions());
    for (const mobile of [false, true]) {
        const context = await browser.newContext({
            viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 },
            hasTouch: mobile, isMobile: mobile
        });
        try {
            const page = await context.newPage();
            const issues = [];
            const requested = new Set();
            const scenery = mobile ? '/assets/images/background-960.webp' : '/assets/images/background-1920.webp';
            await page.route('**/api/last-signal/leaderboard', route => route.fulfill({ json: { player: null, ranking: [] } }));
            await page.addInitScript(() => localStorage.setItem('euphoria.doomsday.v1', JSON.stringify({
                broadcast: true, receiver: true, received: [1, 2, 3], decrypted: true, complete: true
            })));
            page.on('pageerror', error => issues.push(error.message));
            page.on('console', entry => {
                if (entry.type() === 'error' || (entry.type() === 'warning' && /\/static\//.test(entry.text()))) issues.push(entry.text());
            });
            page.on('request', request => {
                const { pathname } = new URL(request.url());
                if (/\/static\//.test(pathname)) issues.push(request.url());
                if (/\/assets\//.test(pathname) && Object.hasOwn(mime, path.extname(pathname))) requested.add(pathname);
            });
            page.on('response', response => {
                if (response.status() >= 400) issues.push(`${response.status()} ${response.url()}`);
            });
            page.on('requestfailed', request => {
                if (request.failure()?.errorText !== 'net::ERR_ABORTED') issues.push(`${request.failure()?.errorText} ${request.url()}`);
            });
            await page.goto(app.url);
            assert.equal(publicPath(await page.locator('meta[property="og:image"]').getAttribute('content')), `${base}${logo}`);
            assert.equal(publicPath(await page.locator('link[rel="icon"]').getAttribute('href')), `${base}${favicon}`);
            assert.equal(publicPath(await page.locator('link[rel="preload"][as="image"]').getAttribute('href')), `${base}${logo}`);

            await page.locator('.intro[data-stage="gate"]').waitFor();
            assert.equal(await imagePath(page.locator('.intro__medallion img')), `${base}${logo}`);
            await page.evaluate(() => document.fonts.ready.then(() => {}));
            assert(await page.evaluate(() => document.fonts.check('16px Anton', 'RAJAGIRI')));
            await page.locator('.intro__enter').click();
            await page.locator('.intro__media[data-playing]').waitFor({ state: 'attached' });
            const video = await page.locator('.intro__video').evaluate(video => video.currentSrc);
            const film = mobile ? 'intro-mobile.mp4' : 'intro-screen.mp4';
            assert.equal(publicPath(video), `${base}/assets/video/${film}`);
            assert.equal(await imagePath(page.locator('.intro__poster')), `${base}/assets/video/poster.jpg`);
            await page.locator('.intro__skip').click();
            await page.locator('.intro[data-stage="reveal"]').waitFor();
            await page.locator('.intro__skip').click();
            await page.locator('.intro').waitFor({ state: 'hidden' });

            assert.equal(await imagePath(page.locator('.brand__button img')), `${base}${logo}`);
            const surfaces = await page.evaluate(() => ({
                mask: getComputedStyle(document.querySelector('.brand__button .brand__glint')).maskImage,
                background: getComputedStyle(document.querySelector('.scenery__art')).backgroundImage,
                grain: getComputedStyle(document.querySelector('.scenery.texture'), '::before').backgroundImage
            }));
            assert.equal(cssImage(surfaces.mask, page.url()), `${base}${logo}`);
            assert.equal(cssImage(surfaces.background, page.url()), `${base}${scenery}`);
            assert.equal(cssImage(surfaces.grain, page.url()), `${base}/assets/images/grain.png`);

            await page.emulateMedia({ reducedMotion: 'reduce' });
            await page.locator('.landing__signal').click();
            await page.locator('.doomsday[open][data-view="broadcast"]').waitFor();
            assert.deepEqual(await page.evaluate(families => families.map(name =>
                [...document.fonts].some(face => face.family.replaceAll('"', '') === name && face.status === 'loaded')), fullFonts),
                fullFonts.map(() => true));
            await page.locator('[data-panel="broadcast"] [data-open="revelation"]').click();
            await page.locator('.doomsday[data-view="revelation"]').waitFor();
            assert.equal(await imagePath(page.locator('.revelation__emblem img')), `${base}${logo}`);
            await page.locator('[data-return]').click();
            await page.locator('.doomsday').waitFor({ state: 'hidden' });

            await page.locator('.landing__game').click();
            await page.locator('[data-start]:enabled').waitFor();
            assert.equal(new URL(page.url()).pathname, `${base}/last-signal.html`);
            for (const href of await page.locator('link[rel="preload"][as="font"]').evaluateAll(links => links.map(link => link.href))) {
                assert(publicPath(href).endsWith('.woff2'), href);
            }
            assert.equal(publicPath(await page.locator('link[rel="icon"]').getAttribute('href'), page.url()), `${base}${favicon}`);
            for (const pathname of requested) assert(pathname.startsWith(`${base}/assets/`), pathname);
            assert.deepEqual(issues, []);
            results.browsers.push({ mobile, requested: [...requested].sort(), issues });
        } finally { await context.close(); }
    }
    console.log(`${results.mode} ${base || '/'}: ${results.files.length} exact asset responses and both Chrome viewport flows passed.`);
} finally {
    await writeFile(path.join(evidence, 'assets.json'), JSON.stringify(results, null, 2) + '\n');
    await browser?.close();
    await app.close();
}
