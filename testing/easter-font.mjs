import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { chromiumOptions, serveBuild } from './fixtures.mjs';

const baseline = process.argv.includes('--baseline');
const evidence = process.env.EUPHORIA_AUDIT_EVIDENCE ? process.env.EUPHORIA_AUDIT_EVIDENCE + '/easter-font' : 'testing/evidence/phase-2/easter-font';
await mkdir(evidence, { recursive: true });
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = '1';
const app = await serveBuild('');
const browser = await chromium.launch(chromiumOptions());

async function state(page) {
    return page.evaluate(() => {
        const panel = document.querySelector('.doomsday');
        const box = selector => {
            const {x,y,width,height} = panel.querySelector(selector).getBoundingClientRect();
            return [x,y,width,height];
        };
        return {
            open: panel.open, pending: document.querySelector('.landing__signal').getAttribute('aria-busy'),
            report: [...document.fonts].filter(face => face.status !== 'unloaded').map(face => [face.family,face.status]),
            heading: box('[data-panel="broadcast"] h2'), labels: box('.doomsday__margin-record')
        };
    });
}

async function scenario(mode) {
    const page = await browser.newPage({ viewport: {width:390,height:844}, hasTouch:true, isMobile:true, reducedMotion:'reduce' });
    const requests = [];
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route(/assets\/fonts\/.*\.woff2$/, async route => {
        requests.push(new URL(route.request().url()).pathname);
        await held;
        if (mode === 'fail') await route.fulfill({ status:200, body:'invalid font fixture', contentType:'font/woff2' });
        else await route.continue();
    });
    try {
        await page.goto(app.url, {waitUntil:'domcontentloaded'});
        const clue = page.locator('.landing__signal');
        await clue.waitFor();
        assert.deepEqual(requests, [], 'Doomsday files must not compete with initial teaser delivery');
        await clue.tap();
        await page.waitForFunction(() => document.fonts.status === 'loading');
        const first = await state(page);
        await page.screenshot({path:path.join(evidence,`${baseline?'before':mode}-first.png`)});
        if (baseline) {
            assert(first.open, 'The old dialog opened before the external faces were ready.');
        } else {
            assert(!first.open && first.pending === 'true');
        }
        let timedOut;
        if (mode === 'timeout') {
            await page.locator('.doomsday[data-font-fallback][open]').waitFor();
            timedOut = await state(page);
        }
        release();
        await page.locator('.doomsday[open][data-view="broadcast"]').waitFor();
        await page.evaluate(() => document.fonts.ready);
        const final = await state(page);
        await page.screenshot({path:path.join(evidence,`${baseline?'before':mode}-settled.png`)});
        if (baseline) assert.notDeepEqual(first.heading, final.heading, 'Compare authored and fallback geometry.');
        else if (mode === 'load') {
            for (const name of ['Big Shoulders Display','Hanken Grotesk','JetBrains Mono']) {
                assert(final.report.some(([family,status]) => family === name && status === 'loaded'), name);
            }
        } else {
            assert.equal(await page.locator('.doomsday').getAttribute('data-font-fallback'), '');
            if (timedOut) assert.deepEqual(final.heading, timedOut.heading, 'A late font must not change the already-open fallback layout.');
            await page.locator('[data-return]').tap();
            await page.locator('.doomsday').waitFor({state:'hidden'});
            assert.equal(await page.evaluate(() => document.activeElement?.matches('.landing__signal')), true);
            if (timedOut) {
                await clue.tap();
                await page.locator('.doomsday[open]:not([data-font-fallback])').waitFor();
            }
        }
        return { first, final, requests, timedOut };
    } finally { release(); await page.close(); }
}

try {
    const result = baseline ? { before:await scenario('load') } : { delayed:await scenario('load'), failed:await scenario('fail'), timeout:await scenario('timeout') };
    await writeFile(path.join(evidence, baseline?'before.json':'after.json'),JSON.stringify(result,null,2)+'\n');
    console.log(baseline ? 'Reproduced fallback font rendering after cold Doomsday activation.' : 'Checked cold Doomsday activation with delayed, failed and timed-out fonts.');
} finally { await browser.close(); await app.close(); }
