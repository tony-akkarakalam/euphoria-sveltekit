import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { chromiumOptions, serveBuild } from './fixtures.mjs';

const base = process.env.EUPHORIA_BASE ?? '';
const evidence = process.env.EUPHORIA_AUDIT_EVIDENCE ?? 'testing/evidence/azure-readiness';
const viewports = [[320,568],[360,640],[375,667],[390,844],[412,915],[768,1024],[1024,768],
    [1280,720],[1366,768],[1440,900],[1920,1080],[1366,600],[1280,550],[1024,600]];
const controls = ['.landing__game','.landing__replay','.landing__signal'];
const app = await serveBuild(base);
const browser = await chromium.launch(chromiumOptions());
const records = [];

async function landing(page) {
    await page.locator('.landing__replay').waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    const state = await page.evaluate(() => {
        const box = element => {
            const r = element.getBoundingClientRect();
            return { left:r.left, top:r.top, right:r.right, bottom:r.bottom };
        };
        const landing = document.querySelector('.landing');
        return { width:innerWidth,height:innerHeight, clientWidth:landing.clientWidth,
            scrollWidth:landing.scrollWidth,scrollHeight:landing.scrollHeight,scrollTop:landing.scrollTop,
            backdrop:box(document.querySelector('.scenery')), controls:[...document.querySelectorAll('.landing__game,.landing__replay,.landing__signal')].map(box) };
    });
    assert.equal(state.clientWidth, state.scrollWidth, 'Landing horizontal overflow');
    assert(state.backdrop.top <= 1 && state.backdrop.bottom >= state.height - 1, 'Backdrop must cover the viewport');
    return state;
}

async function inViewport(locator, width, height) {
    const box = await locator.boundingBox();
    assert(box && box.x >= -1 && box.y >= -1 && box.x+box.width <= width+1 && box.y+box.height <= height+1,
        `Control clipped at ${width}×${height}: ${JSON.stringify(box)}`);
}

try {
    await mkdir(evidence, { recursive:true });
    for (const [width,height] of viewports) {
        const touch = width <= 768;
        const context = await browser.newContext({ viewport:{width,height}, hasTouch:touch, isMobile:touch,
            deviceScaleFactor:width === 412 ? 3 : width === 1920 ? 2 : 1 });
        try {
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.route('**/api/last-signal/leaderboard', route => route.fulfill({ json:{player:null,ranking:[]} }));
            await page.addInitScript(() => localStorage.setItem('euphoria.doomsday.v1',JSON.stringify({
                broadcast:true,receiver:true,received:[1,2,3],decrypted:true,complete:true
            })));
            await page.goto(app.url);
            await page.locator('.intro[data-stage="gate"]').waitFor();
            assert.equal(await page.getByRole('button',{name:'Start the Euphoria intro'}).count(),1);
            await page.getByRole('button',{name:'Skip intro'}).click();
            await page.locator('.intro[data-stage="reveal"]').waitFor();
            await page.getByRole('button',{name:'Skip intro'}).click();
            await page.locator('.intro').waitFor({state:'hidden'});
            const state = await landing(page);
            for (const selector of controls) await inViewport(page.locator(selector),width,height);
            const [a,b,c] = state.controls;
            const overlap = (p,q) => p.left < q.right && p.right > q.left && p.top < q.bottom && p.bottom > q.top;
            assert(!overlap(a,b) && !overlap(a,c) && !overlap(b,c));
            await page.locator('.landing__game').focus();
            assert.equal((await landing(page)).scrollTop,state.scrollTop,'Footer focus scrolled landing');
            if (height <= 600 && !touch) await page.screenshot({path:`${evidence}/landing-${width}x${height}.png`});

            await page.emulateMedia({reducedMotion:'reduce'});
            const signal = page.getByRole('button',{name:'Inspect unidentified signal'});
            await signal.press('Enter');
            await page.locator('.doomsday[data-view="broadcast"]').waitFor();
            assert.equal(await page.evaluate(() => document.activeElement?.id),'broadcast-heading');
            await page.locator('[data-panel="broadcast"] [data-open="revelation"]').click();
            await page.locator('.doomsday[data-view="revelation"]').waitFor();
            assert(await page.getByRole('heading',{name:/YOU WERE NEVER COUNTING DOWN/i}).isVisible());
            await page.locator('[data-return]').click();
            await page.locator('.doomsday').waitFor({state:'hidden'});
            assert(await signal.evaluate(node=>document.activeElement===node));

            await page.getByRole('link',{name:'Play Last Signal - Game'}).click();
            await page.locator('[data-start]:enabled').waitFor();
            await page.locator('[data-start]').click();
            await page.locator('.signal-flight[open]').waitFor();
            assert(await page.locator('[data-field]').evaluate(node=>document.activeElement===node));
            await inViewport(page.locator('[data-field]'),width,height);
            if (touch) await inViewport(page.locator('[data-joystick]'),width,height);
            await page.getByRole('button',{name:'Pause',exact:true}).click();
            await page.getByRole('button',{name:'Return to briefing',exact:true}).click();
            await page.locator('.signal-flight').waitFor({state:'hidden'});
            assert(await page.locator('[data-start]').evaluate(node=>document.activeElement===node));
            assert.deepEqual(errors,[]);
            records.push({width,height,touch,landing:state});
            console.log(`PASS ${width}×${height}: gate, landing, focus, revelation and practice canvas`);
        } finally { await context.close(); }
    }

    const page = await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});
    await page.goto(app.url);
    for (const [width,height] of [[1366,600],[1366,581],[1920,581]]) {
        await page.setViewportSize({width,height});
        assert.equal((await landing(page)).height,height);
        for (const selector of controls) await inViewport(page.locator(selector),width,height);
    }
    await page.setViewportSize({width:1024,height:400});
    await page.evaluate(() => { document.documentElement.style.fontSize = '125%'; });
    await page.locator('.landing__game').focus();
    const scaled = await landing(page);
    for (const selector of controls) await inViewport(page.locator(selector),1024,400);
    records.push({ resizedAndTextScaled:scaled });
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    await page.setViewportSize({width:1280,height:350});
    const shortest = await landing(page);
    for (const selector of controls) await inViewport(page.locator(selector),1280,350);
    await page.locator('.landing__replay').focus();
    assert.equal((await landing(page)).scrollTop,shortest.scrollTop,'Footer focus scrolled at 1280×350');
    await page.screenshot({ path:`${evidence}/landing-1280x350.png` });
    records.push({ resized:shortest });
    console.log('PASS live resize, 125% root text scaling at 1024×400 and controls at 1280×350');
    await page.close();
} finally {
    await writeFile(`${evidence}/device-layout.json`,JSON.stringify({browser:browser.version(),base,records},null,2)+'\n');
    await browser.close();
    await app.close();
}
