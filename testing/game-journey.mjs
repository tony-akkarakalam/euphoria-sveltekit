import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { chromiumOptions, serveBuild } from './fixtures.mjs';

const db = new URL(process.env.DATABASE_URL ?? 'about:blank');
assert.equal(process.env.EUPHORIA_TEST_DATABASE,'1');
assert(['127.0.0.1','localhost','[::1]'].includes(db.hostname));
process.env.EUPHORIA_ALLOW_LOCAL = process.env.EUPHORIA_RANKED = '1';
process.env.EUPHORIA_RUN_KEY = randomBytes(32).toString('hex');
process.env.EUPHORIA_RATE_KEY = randomBytes(32).toString('hex');
const app = await serveBuild('');
const browser = await chromium.launch(chromiumOptions());
const evidence = process.env.EUPHORIA_AUDIT_EVIDENCE ? process.env.EUPHORIA_AUDIT_EVIDENCE + '/journey' : 'testing/evidence/phase-2/journey';
await mkdir(evidence, { recursive:true });
const errors = [];
const options = { viewport:{width:1366,height:768} };
const primary = await browser.newContext(options);
const mobile = await browser.newContext({viewport:{width:390,height:844}, hasTouch:true, isMobile:true, reducedMotion:'reduce'});

async function capturePage(context) {
    const page = await context.newPage();
    page.on('pageerror', error=>errors.push(error.message));
    page.on('console', message=>{
        const controlledDrop = message.location().url.endsWith('/submit-score') && message.text().includes('net::ERR_FAILED');
        if (message.type()==='error' && !controlledDrop) errors.push(message.text());
    });
    return page;
}

try {
    const name = 'Journey_' + randomBytes(4).toString('hex');
    const page = await capturePage(primary);
    await page.goto(app.url);
    await page.locator('.intro[data-stage="gate"]').waitFor();
    await page.locator('.intro__skip').click();
    await page.locator('.intro[data-stage="reveal"]').waitFor();
    await page.locator('.intro__skip').click();
    await page.locator('.intro').waitFor({ state:'hidden' });
    await page.locator('.landing__game').click();
    assert.equal(new URL(page.url()).pathname, '/last-signal.html');
    const registration = page.locator('[data-register]');
    await registration.locator('input').fill(name);
    await registration.getByRole('button').click();
    await page.locator('[data-credential]').waitFor();
    const id = await page.locator('[data-issued-id]').textContent();
    const code = await page.locator('[data-issued-code]').textContent();
    assert.match(id, /^LS-[a-f0-9]{16}$/);
    assert.match(code, /^[a-f0-9]{64}$/);
    const downloadWait = page.waitForEvent('download');
    await page.locator('[data-download-record]').click();
    const download = await downloadWait;
    assert.equal(download.suggestedFilename(),'Euphoria-Last-Signal-Recovery-Record.txt');
    const receipt = await readFile(await download.path(),'utf8');
    assert(receipt.includes(id) && receipt.includes(code), 'Download contains the two values shown in the receipt.');
    await page.locator('[data-dismiss-code]').click();
    assert.equal(await page.locator('[data-issued-code]').textContent(),'');
    await page.reload();
    await page.locator('[data-profile]').waitFor();
    assert.equal(await page.locator('[data-pilot]').textContent(),name);

    let rankedRequests = 0;
    const submissions = [];
    page.on('request', request => {
        if (request.url().includes('/start-run')) rankedRequests++;
        if (request.url().includes('/submit-score')) submissions.push(request.postDataJSON());
    });
    await page.locator('[data-start]').click();
    assert.equal(await page.locator('[data-flight-mode]').textContent(),'Practice transmission');
    await page.locator('[data-pause]').click();
    await page.locator('[data-end]').click();
    await page.locator('[data-exit]').click();
    assert.equal(rankedRequests,0,'Practice is separate even for a signed-in pilot.');

    const second = await capturePage(mobile);
    await second.goto(new URL('last-signal.html',app.url).href);
    await second.getByText('Recover a pilot identity',{exact:true}).tap();
    await second.locator('#pilot-id').fill(id);
    await second.locator('#pilot-code').fill(code);
    await second.locator('[data-recover] button').tap();
    await second.locator('[data-profile]').waitFor();
    assert.equal(await second.locator('[data-pilot]').textContent(),name);
    assert(await second.locator('[data-credential]').isHidden());

    let committed;
    await page.route('**/api/last-signal/submit-score', async route => {
        const response = await route.fetch();
        if (committed) return route.fulfill({ response });
        assert.equal(response.status(),200);
        committed = await response.json();
        await route.abort('failed');
    });
    await page.locator('[data-ranked-start]').click();
    await page.locator('.signal-flight[open]').waitFor();
    assert.equal(await page.locator('[data-flight-mode]').textContent(),'Ranked transmission');
    await page.waitForFunction(() => /^[0-9]+:0[4-9]$/.test(document.querySelector('[data-elapsed]').textContent));
    await page.screenshot({path:evidence+'/ranked-flight.png'});
    await page.locator('[data-pause]').click();
    await page.locator('[data-end]').click();
    await page.getByText(/verified points/i).waitFor();
    await page.screenshot({path:evidence+'/verified-result.png'});
    assert.equal(rankedRequests,1);
    assert.equal(submissions.length,2);
    assert.deepEqual(submissions[1],submissions[0]);
    const response = await primary.request.post(new URL('api/last-signal/submit-score',app.url).href,
        { data:submissions[0], headers:{Origin:new URL(app.url).origin} });
    assert.equal(response.status(),200);
    assert.deepEqual(await response.json(),committed);
    await page.locator('[data-exit]').click();
    await second.reload();
    await second.locator('.signal-ranking').waitFor();
    assert.equal(await second.locator('[data-pilot]').textContent(),name);
    await second.locator('[data-history] summary').tap();
    assert.equal(await second.locator('[data-history-list] li').count(),1);
    await second.screenshot({path:evidence+'/mobile-records.png',fullPage:true});
    await second.locator('[data-signout]').tap();
    await second.locator('[data-register]').waitFor();
    assert.deepEqual(errors,[]);
    console.log('Chrome journey passed: teaser link, registration, private download, reload, practice, second-browser recovery, ranked play, lost-response retry, one board record and sign-out.');
} finally { await browser.close(); await app.close(); }
