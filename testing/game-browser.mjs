import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { chromiumOptions, serveBuild, serveReference } from './fixtures.mjs';

const evidence = process.env.EUPHORIA_AUDIT_EVIDENCE ? process.env.EUPHORIA_AUDIT_EVIDENCE + '/game' : 'testing/evidence/phase-2/game';
await mkdir(evidence, { recursive: true });
const build = await serveBuild('');
const reference = process.env.EUPHORIA_QA_APP_ONLY === '1' ? null : await serveReference('../test euphoria/build/site');
const browser = await chromium.launch(chromiumOptions());
const metrics = [];

async function setup(site, viewport, touch, original, seed = 908071) {
    const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.route(original ? '**/api/index.php?*' : '**/api/last-signal/**', route =>
        route.fulfill({ status: 200, contentType: 'text/plain', body: 'Offline fixture' }));
    await page.addInitScript(seed => {
        const original = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = buffer => {
            if (buffer instanceof Uint32Array && buffer.length === 1) { buffer[0] = seed - 1; return buffer; }
            return original(buffer);
        };
    }, seed);
    const issues = [];
    page.on('pageerror', error => issues.push(error.message));
    page.on('console', message => { if (message.type() === 'error') issues.push(message.text()); });
    await page.goto(new URL('last-signal.html', site.url).href);
    await page.locator('[data-start]:enabled').waitFor();
    await page.getByText('Shared records are offline. Practice is available.', { exact: true }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    return { page, context, issues };
}

const geometry = async (page, selectors) => Promise.all(selectors.map(selector => page.locator(selector).boundingBox()));

try {
    for (const [width, height, touch] of [[320,568,true],[320,640,true],[360,640,true],[375,667,true],[390,844,true],
        [430,932,true],[568,320,true],[768,1024,true],[1366,768,false],[1440,900,false],[1920,1080,false]]) {
        const viewport = { width, height };
        const [app, old] = await Promise.all([setup(build, viewport, touch, false), reference && setup(reference, viewport, touch, true)]);
        const views = old ? [app, old] : [app];
        try {
            const selectors = ['.signal-header', '.signal-hero h1', '.signal-hero__plate', '.signal-records', '.signal-brief', '[data-start]'];
            let geometryDiff;
            if (old) {
                const [actual, baseline] = await Promise.all(views.map(({ page }) => geometry(page, selectors)));
                geometryDiff = Math.max(...actual.flatMap((rect,i) => Object.keys(rect).map(key => Math.abs(rect[key] - baseline[i][key]))));
                assert(geometryDiff < 1, `${width}×${height} max geometry difference ${geometryDiff}`);
                const [art, originalArt] = await Promise.all(views.map(({page})=>page.locator('[data-star-chart]').evaluate(canvas=>canvas.toDataURL())));
                assert.equal(art, originalArt, 'The orbital survey canvas should be pixel-identical.');
            }
            await Promise.all(views.map(async ({ page }, i) => {
                await page.screenshot({ path: path.join(evidence, `${i?'original':'svelte'}-brief-${width}x${height}.png`) });
                await page.locator('[data-start]').click();
                await page.locator('.signal-flight[open]').waitFor();
                assert.equal(await page.locator('[data-flight-mode]').textContent(), 'Practice transmission');
                assert.equal(await page.locator('.flight__deck').getAttribute('data-steering'), touch ? 'joystick' : 'keys');
            }));
            const [box, oldBox] = await Promise.all(views.map(({page})=>page.locator('[data-field]').boundingBox()));
            if (oldBox) {
                assert.equal(box.width, oldBox.width);
                assert.equal(box.height, oldBox.height);
            }
            const { page } = app;
            if (touch) {
                const cdp = await app.context.newCDPSession(page);
                const stick = await page.locator('[data-joystick]').boundingBox();
                const point = { x: Math.round(stick.x + .75 * stick.width), y: Math.round(stick.y + .48 * stick.height), id: 1 };
                await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[point]});
                await page.locator('[data-joystick][data-held]').waitFor();
                await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
                await page.locator('[data-joystick]:not([data-held])').waitFor();
                await page.locator('[data-pause]').tap();
                await page.locator('label[for="flight-keys"]').tap();
                await page.locator('[data-resume]').tap();
                assert.equal(await page.locator('.flight__deck').getAttribute('data-steering'), 'keys');
                assert.equal(await page.locator('[data-vector]:visible').count(), 8);
                const pad = await page.locator('[data-vector="1,-1"]').boundingBox();
                await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[{x:Math.round(pad.x+pad.width/2), y:Math.round(pad.y+pad.height/2), id:2}]});
                await page.locator('[data-vector="1,-1"][data-held]').waitFor();
                await cdp.send('Input.dispatchTouchEvent', {type:'touchCancel', touchPoints:[]});
                await page.locator('[data-vector="1,-1"]:not([data-held])').waitFor();
            } else {
                await page.keyboard.down('ArrowRight');
                await page.waitForTimeout(250);
                await page.keyboard.up('ArrowRight');
                await page.keyboard.press('KeyP');
                assert.equal(await page.locator('[data-flight-heading]').textContent(), 'Link paused');
                await page.locator('label[for="flight-joystick"]').click();
                await page.locator('[data-resume]').click();
                const stick = await page.locator('[data-joystick]').boundingBox();
                await page.mouse.move(stick.x + stick.width * .8, stick.y + stick.height * .4);
                await page.mouse.down();
                await page.locator('[data-joystick][data-held]').waitFor();
                await page.mouse.up();
                await page.locator('[data-joystick]:not([data-held])').waitFor();
            }
            await page.screenshot({ path: path.join(evidence, `svelte-flight-${width}x${height}.png`) });
            await old?.page.screenshot({ path: path.join(evidence, `original-flight-${width}x${height}.png`) });
            await page.locator('[data-pause]').click();
            const score = await page.locator('[data-score]').innerText();
            await page.waitForTimeout(150);
            assert.equal(await page.locator('[data-score]').innerText(), score);
            await page.locator('[data-end]').click();
            assert.match(await page.locator('[data-flight-message]').innerText(), /Practice flight/);
            await page.locator('[data-restart]').click();
            await page.locator('[data-overlay]').waitFor({ state: 'hidden' });
            await page.keyboard.press('Escape');
            await page.locator('[data-overlay]').waitFor();
            await page.locator('[data-resume]').click();
            await page.evaluate(() => {
                Object.defineProperty(document, 'hidden', { configurable: true, value: true });
                document.dispatchEvent(new Event('visibilitychange'));
            });
            await page.locator('[data-overlay]').waitFor();
            await page.locator('[data-exit]').click();
            assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-start')), true);
            assert.deepEqual(app.issues, []);
            if (old) assert.deepEqual(old.issues, []);
            metrics.push({ viewport, touch, geometryDiff, canvas: box });
            console.log(`${width}x${height} practice, controls, pause, restart, focus and geometry passed`);
        } finally { await Promise.all(views.map(({ context }) => context.close())); }
    }
    const outcomes = [];
    for (const [site, legacy] of reference ? [[reference,true],[build,false]] : [[build,false]]) {
        const {page,context,issues} = await setup(site,{width:1366,height:768},false,legacy,1);
        try {
            await page.locator('[data-start]').click();
            await page.locator('[data-overlay]').waitFor({ timeout:35000 });
            assert.match(await page.locator('[data-flight-heading]').textContent(), /^Transmission lost$/);
            const summary = await page.locator('[data-flight-message]').textContent();
            outcomes.push(summary);
            await page.screenshot({path:path.join(evidence,`${legacy?'original':'svelte'}-natural-result.png`)});
            assert.equal(await page.locator('[data-hull]').textContent(),'0');
            await page.locator('[data-restart]').click();
            await page.locator('[data-overlay]').waitFor({state:'hidden'});
            assert.equal(await page.locator('[data-hull]').textContent(),'3');
            assert.deepEqual(issues,[]);
        } finally { await context.close(); }
    }
    assert.equal(outcomes.at(-1), reference ? outcomes[0] : '197 points · 0:16 survival · 0 energy. Practice flight.');
    metrics.push({ naturalEnd: outcomes.at(-1) });
    console.log(`Natural hull loss matches the ${reference ? 'live reference' : 'stored reference'} result. Restart restores all three hull sections.`);
} finally {
    await writeFile(path.join(evidence, 'results.json'), JSON.stringify(metrics, null, 2) + '\n');
    await browser.close();
    await build.close();
    await reference?.close();
}
