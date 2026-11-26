import assert from 'node:assert/strict';

const progressKey = 'euphoria.doomsday.v1';
const sessionKey = 'euphoria-teaser.intro.complete';
const clue = '.landing__signal';
const receiver = '[data-panel="receiver"]';
const terminal = '[data-panel="terminal"]';
const revelation = '[data-panel="revelation"]';
const readFrequency = '#carrier-frequency';
const scan = '[data-scan-state]';
const log = '.terminal__log';
const command = '#terminal-command';

async function openReceiver(page, expectBusyCursor = false) {
    await page.locator(clue).click();
    if (expectBusyCursor) {
        await page.waitForFunction(() => document.querySelector('.landing__signal').getAttribute('aria-busy') === 'true'
            && document.querySelector('.metal-cursor')?.dataset.mode === 'wait');
    }
    await page.locator('.doomsday[open][data-view="broadcast"]').waitFor();
    assert.match(await page.locator('[data-panel="broadcast"]').innerText(), /FICTIONAL EMERGENCY BROADCAST/i);
    assert.match(await page.locator('.doomsday__margin-record').first().innerText(), /one step above the quiet edge/i);
    assert.match(await page.locator('.doomsday__game').getAttribute('href'), /last-signal\.html$/);
    await page.locator('[data-panel="broadcast"] [data-open="receiver"]').click();
    await page.locator(receiver).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'receiver-heading');
}

async function tune(page, frequency, expected) {
    await page.locator(readFrequency).evaluate((control, frequency) => {
        control.value = frequency;
        control.dispatchEvent(new Event('input', { bubbles: true }));
    }, frequency);
    assert.equal(await page.locator(readFrequency).getAttribute('aria-valuetext'), `${(frequency / 10).toFixed(1)} megahertz`);
    await page.waitForFunction(expected => document.querySelector('[data-scan-state]').textContent === expected, expected);
    assert.equal(await page.locator('#carrier-strength').evaluate(node => node.value), expected.startsWith('Fragment') ? 94 : 16);
}

async function run(page, text) {
    await page.locator(command).fill(text);
    await page.locator(command).press('Enter');
}

async function restoredViews({ open, build, reference, capture, compare, fixedTime }) {
    const tests = await Promise.all([open(390, 844, { touch: true, reducedMotion: 'reduce' }), open(390, 844, { touch: true, reducedMotion: 'reduce' })]);
    try {
        const urls = [reference.url, build.url];
        await Promise.all(tests.map(async ({ page }, index) => {
            await page.clock.setFixedTime(fixedTime);
            await page.addInitScript(({ progressKey }) => {
                localStorage.setItem(progressKey, JSON.stringify({ broadcast: true, receiver: true, received: [1,2,3], decrypted: true, complete: true }));
            }, { progressKey });
            await page.goto(urls[index]);
            // Compare settled panels without Chrome's transient native tap highlight.
            // The journey tests below still exercise the real touch interactions.
            await page.locator(clue).press('Enter');
            await page.locator('.doomsday[open]').waitFor();
        }));
        for (const view of ['broadcast', 'receiver', 'terminal', 'revelation']) {
            if (view !== 'broadcast') {
                await Promise.all(tests.map(async ({ page }) => {
                    const previous = { receiver: 'broadcast', terminal: 'receiver', revelation: 'terminal' }[view];
                    await page.locator(`[data-panel="${previous}"] [data-open="${view}"]`).press('Enter');
                }));
            }
            const shots = await Promise.all(tests.map(({ page }) => capture(page, `[data-panel="${view}"]`)));
            await compare(...shots, `doomsday-${view}-390x844.jpg`);
        }
        for (const test of tests) {
            const { page } = test;
            assert.equal(await page.locator('.revelation__first').innerText(), 'YOU WERE NEVER COUNTING DOWN TO THE END.');
            assert.match(await page.locator('.revelation__second').innerText(), /YOU WERE COUNTING DOWN\s+TO EUPHORIA\./);
            await page.locator('.revelation__actions button').tap();
            assert.equal(await page.evaluate(() => document.activeElement?.id), 'revelation-heading');
            await page.locator('[data-return]').tap();
            await page.locator('.doomsday').waitFor({ state: 'hidden' });
            assert.equal(await page.locator(clue).evaluate(node => node === document.activeElement), true);
            test.clean();
        }
    } finally {
        await Promise.all(tests.map(test => test.context.close()));
    }
}

async function discoveryJourney({ open, build, buildPaths, measurements }) {
    const test = await open(1366, 768);
    const { page, context, requests } = test;
    try {
        await page.addInitScript(key => sessionStorage.setItem(key, '1'), sessionKey);
        await page.goto(build.url);
        await page.locator(clue).waitFor();
        assert(!requests.some(url => url.endsWith(buildPaths.discovery)));
        await page.locator(clue).focus();
        await page.keyboard.press('Enter');
        await page.locator('.doomsday[open]').waitFor();
        assert(requests.some(url => url.endsWith(buildPaths.discovery)));
        assert(!await page.locator('[data-panel="broadcast"] [data-open="terminal"]').isVisible());
        assert(!await page.locator('[data-panel="broadcast"] [data-open="revelation"]').isVisible());
        await page.locator('[data-panel="broadcast"] [data-open="receiver"]').click();
        await page.locator(receiver).waitFor();
        assert.match(await page.locator(readFrequency).ariaSnapshot(), /slider "Carrier frequency"/i);
        const aria = await page.locator('.receiver__message').ariaSnapshot();
        assert.match(aria, /status/);
        assert.equal(await page.locator(readFrequency).inputValue(), '712');
        assert.equal(await page.locator('[data-fragments]').textContent(), '0 / 3 fragments recovered');
        await page.locator(receiver).evaluate(panel => {
            const control = panel.querySelector('#carrier-frequency');
            control.value = '719';
            control.dispatchEvent(new Event('input', { bubbles: true }));
            panel.querySelector('[data-open="broadcast"]').click();
        });
        await page.locator('[data-panel="broadcast"] [data-open="receiver"]').click();
        assert.equal(await page.locator(scan).textContent(), 'Listening');
        assert.equal(await page.locator('[data-fragments]').textContent(), '0 / 3 fragments recovered');

        const recovered = ['Fragment 01 / recovered', 'Fragment 02 / recovered', 'Fragment 03 / recovered'];
        const carrierPairs = [[713,714], [716,717], [719,720]];
        for (let fragment = 0; fragment < 3; fragment++) {
            for (let tier = 1; tier <= 3; tier++) {
                for (const quiet of [715, 718]) await tune(page, quiet, 'No stable carrier');
                assert.match(await page.locator('[data-diagnostic]').innerText(), new RegExp(`Residual diagnostic / 0${tier}`));
                if (fragment === 0 && tier === 1) {
                    await page.reload();
                    await openReceiver(page);
                    assert.match(await page.locator('[data-diagnostic]').innerText(), /Residual diagnostic \/ 01/);
                }
            }
            if (fragment === 0) {
                // Verify a hidden tab discards the pending carrier instead of writing progress.
                await page.locator(readFrequency).evaluate(control => {
                    control.value = '713';
                    control.dispatchEvent(new Event('input', { bubbles: true }));
                    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
                    document.dispatchEvent(new Event('visibilitychange'));
                });
                assert.equal(await page.locator(scan).textContent(), 'Scan paused');
                assert.equal(await page.locator('[data-fragments]').textContent(), '0 / 3 fragments recovered');
                await page.evaluate(() => {
                    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
                    document.dispatchEvent(new Event('visibilitychange'));
                });
                await page.locator(readFrequency).evaluate(control => {
                    control.value = '719';
                    control.dispatchEvent(new Event('input', { bubbles: true }));
                });
                await tune(page, 712, 'No stable carrier');
                await page.locator(readFrequency).focus();
                await page.keyboard.press('ArrowRight');
                await page.waitForFunction(() => document.querySelector('[data-scan-state]').textContent === 'Fragment 01 / recovered');
            } else {
                await tune(page, carrierPairs[fragment][0], recovered[fragment]);
            }
            await tune(page, carrierPairs[fragment][1], recovered[fragment]);
            assert.equal(await page.locator('[data-fragments]').textContent(), `${fragment + 1} / 3 fragments recovered`);
            const note = page.locator('[data-scan-note]');
            assert(await note.isVisible());
            if (fragment === 1) {
                await page.locator(`${receiver} [data-open="terminal"]`).click();
                assert.equal(await page.evaluate(() => document.activeElement?.id), 'terminal-command');
                assert.equal(await page.locator(command).getAttribute('maxlength'), '80');
                await run(page, 'help');
                const help = await page.locator(log).innerText();
                assert.match(help, /List archive commands/);
                assert(!help.includes('Reassemble the archive message.'));
                await run(page, 'status');
                assert.match(await page.locator(log).innerText(), /Fragments: 2 \/ 3/);
                await run(page, 'scan');
                assert.match(await page.locator(log).innerText(), /01 \/ 02/);
                await run(page, 'decrypt');
                assert.match(await page.locator(log).innerText(), /1 required carrier fragment/);
                await run(page, 'euphoria');
                assert.match(await page.locator(log).innerText(), /MESSAGE IS STILL SEALED/);
                for (const text of ['unknown one', 'unknown two', 'unknown three']) await run(page, text);
                assert.match(await page.locator(log).innerText(), /CARRIER IS STILL INCOMPLETE/);
                assert.match(await page.locator(log).innerText(), /PART OF THE RECORD IS MISSING/);
                await page.locator(command).fill('in-progress draft');
                await page.locator(command).press('ArrowUp');
                assert.equal(await page.locator(command).inputValue(), 'unknown three');
                await page.locator(command).press('ArrowDown');
                assert.equal(await page.locator(command).inputValue(), 'in-progress draft');
                await run(page, '<img src=x onerror=window.qaUnexpected=true>');
                assert.equal(await page.locator(`${log} img`).count(), 0);
                assert.match(await page.locator(log).innerText(), /<img src=x/);
                await page.locator(`${terminal} [data-open="receiver"]`).click();
            }
        }

        await page.locator(`${receiver} [data-open="terminal"]`).click();
        assert.match(await page.locator(log).innerText(), /THE MESSAGE REMAINS SEALED/);
        await run(page, 'scan');
        assert.match(await page.locator(log).innerText(), /01 \/ 02 \/ 03/);
        await run(page, 'unknown sealed');
        assert.match(await page.locator(log).innerText(), /THE SYSTEM IS WAITING FOR AN ACTION/);
        await run(page, '  DeCrYpT  ');
        assert.match(await page.locator(log).innerText(), /MESSAGE DECRYPTED/);
        assert.match(await page.locator(log).innerText(), /RESTORATION REQUIRES A NAME/);
        await run(page, 'HELP');
        assert.match(await page.locator(log).innerText(), /Reassemble the archive message/);
        await run(page, 'status');
        assert.match(await page.locator(log).innerText(), /Message: decrypted\s+Handshake: pending/);
        await run(page, 'unknown restored');
        assert.match(await page.locator(log).innerText(), /NO MATCH FOR THAT NAME/);
        assert(!await page.locator(`${terminal} [data-open="revelation"]`).isVisible());
        await run(page, '  EuPhOrIa  ');
        assert.match(await page.locator(log).innerText(), /ARCHIVE HANDSHAKE COMPLETE/);
        await run(page, 'help');
        assert.match(await page.locator(log).innerText(), /Confirm the archive handshake/);
        await run(page, 'status');
        assert.match(await page.locator(log).innerText(), /Handshake: complete/);
        await run(page, 'unknown complete');
        assert.match(await page.locator(log).innerText(), /THE ARCHIVE IS OPEN/);
        assert(await page.locator(terminal).isVisible());
        const progress = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), progressKey);
        assert.deepEqual(progress, { broadcast: true, receiver: true, received: [1,2,3], terminalUnlocked: true, decrypted: true, complete: true, diagnostics: [3,3,3] });

        const bounded = await page.locator(command).evaluate(input => {
            for (let i = 0; i < 36; i++) {
                input.value = `test history ${i}`;
                input.form.requestSubmit();
            }
            const entries = document.querySelector('.terminal__log').children.length;
            for (let i = 0; i < 40; i++) input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
            return [entries, input.value];
        });
        assert.deepEqual(bounded, [24, 'test history 4']);
        assert(await page.locator(log).evaluate(node => node.scrollHeight > node.clientHeight && node.scrollTop > 0));
        const beforeEmpty = await page.locator(log).innerText();
        await run(page, '   ');
        assert.equal(await page.locator(log).innerText(), beforeEmpty);
        await run(page, 'clear');
        assert.equal(await page.locator(log).innerText(), '');
        await page.locator(`${terminal} [data-open="revelation"]`).click();
        await page.locator(revelation).waitFor();
        await page.evaluate(async url => { window.qaMotion = (await import(url)).gsap; }, new URL(buildPaths.gsap, build.url).href);
        await page.waitForFunction(() => window.qaMotion.globalTimeline.getChildren(false, false, true).some(track => track.labels?.secondLine === 2.86));
        const lengths = await page.evaluate(() => {
            const timeline = window.qaMotion.globalTimeline.getChildren(false, false, true).find(track => track.labels?.secondLine === 2.86);
            timeline.pause(1.50);
            const atFirstLine = Number(getComputedStyle(document.querySelector('.revelation__first')).opacity);
            const secondStillHeld = Number(getComputedStyle(document.querySelector('.revelation__second')).opacity);
            timeline.pause(3.50);
            const atSecondLine = Number(getComputedStyle(document.querySelector('.revelation__second')).opacity);
            return [atFirstLine, secondStillHeld, atSecondLine, timeline.duration()];
        });
        assert(lengths[0] > .3 && lengths[1] === 0 && lengths[2] > .5);
        assert(Math.abs(lengths[3] - 4.83) < .001);
        await page.evaluate(() => {
            window.qaMotion.globalTimeline.getChildren(false, false, true).find(track => track.labels?.secondLine === 2.86).seek(4.79);
        });
        await page.locator('.revelation__actions button').click();
        assert.equal(await page.evaluate(() => document.activeElement?.id), 'revelation-heading');
        await page.keyboard.press('Escape');
        await page.locator('.doomsday').waitFor({ state: 'hidden' });
        assert.equal(await page.locator(clue).evaluate(node => node === document.activeElement), true);
        await page.reload();
        await page.locator(clue).click();
        await page.locator('[data-panel="broadcast"] [data-open="revelation"]').waitFor();
        await page.locator('[data-panel="broadcast"] [data-open="terminal"]').click();
        await run(page, 'exit');
        await page.locator('.doomsday').waitFor({ state: 'hidden' });
        measurements.revelation = { firstLine: 1.16, secondLine: 2.86, totalSeconds: lengths[3] };
        test.clean();
    } finally {
        await context.close();
    }
}

async function storageAndViewport({ open, build }) {
    for (const kind of ['malformed JSON', 'invalid schema', 'blocked']) {
        const test = await open(320, 640, { touch: true, reducedMotion: 'reduce' });
        try {
            const { page } = test;
            await page.addInitScript(({ kind, progressKey }) => {
                if (kind === 'blocked') {
                    for (const name of ['getItem', 'setItem']) Storage.prototype[name] = () => { throw new Error('QA storage unavailable'); };
                } else if (kind === 'malformed JSON') {
                    localStorage.setItem(progressKey, '{broken');
                } else {
                    localStorage.setItem(progressKey, JSON.stringify({ broadcast: true, receiver: false, received: [2,3,999], decrypted: true, complete: true, diagnostics: [-1,'3',9] }));
                }
            }, { kind, progressKey });
            await page.goto(build.url);
            await openReceiver(page);
            assert.equal(await page.locator('[data-fragments]').textContent(), '0 / 3 fragments recovered');
            assert(!await page.locator('[data-diagnostic]').isVisible());
            const range = await page.locator(readFrequency).boundingBox();
            const touch = await test.context.newCDPSession(page);
            const y = range.y + range.height / 2;
            await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: range.x + 8, y }] });
            await touch.send('Input.dispatchTouchEvent', {
                type: 'touchMove', touchPoints: [{ x: range.x + range.width / 2, y }]
            });
            await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await touch.detach();
            await page.waitForFunction(() => document.querySelector('[data-scan-state]').textContent === 'Fragment 02 / recovered');
            assert.equal(await page.locator('[data-fragments]').textContent(), '1 / 3 fragments recovered');
            await page.locator(`${receiver} [data-open="terminal"]`).tap();
            assert.equal(await page.evaluate(() => document.activeElement?.id), 'terminal-heading');
            await page.evaluate(() => {
                Object.defineProperty(window.visualViewport, 'height', { value: 345 });
                Object.defineProperty(window.visualViewport, 'offsetTop', { value: 12 });
                window.visualViewport.dispatchEvent(new Event('resize'));
            });
            assert.equal(await page.locator('.doomsday').evaluate(node => node.style.getPropertyValue('--signal-height')), '345px');
            const result = await page.locator('.doomsday').evaluate(node => ({ box: node.getBoundingClientRect().top, width: node.clientWidth, scroll: node.scrollWidth }));
            assert.equal(result.box, 12);
            assert.equal(result.width, result.scroll);
            await page.locator(command).fill('scan');
            await page.locator('.terminal__form button').tap();
            assert.match(await page.locator(log).innerText(), /Recovered fragments: 02/);
            await page.locator('[data-return]').tap();
            await page.locator('.doomsday').waitFor({ state: 'hidden' });
            assert.equal(await page.locator('.doomsday').evaluate(node => node.style.getPropertyValue('--signal-height')), '');
            test.clean();
        } finally {
            await test.context.close();
        }
    }
}

async function landingInteractions({ open, build, buildPaths, measurements }) {
    const test = await open(1366, 768);
    try {
        const { page } = test;
        await page.addInitScript(key => sessionStorage.setItem(key, '1'), sessionKey);
        await page.goto(build.url);
        await page.locator(clue).waitFor();
        assert.equal(await page.locator(clue).evaluate(node => getComputedStyle(node, '::after').animationIterationCount), '2');
        const emblem = page.locator('.brand__button');
        await page.mouse.move(5, 5);
        assert.equal(await page.locator('.metal-cursor').getAttribute('data-mode'), 'rest');
        await emblem.hover();
        await page.locator('.brand__emblem[data-engaged]').waitFor();
        assert(await page.locator('.scenery__response').evaluate(node => node.style.getPropertyValue('--light-x')));
        assert.equal(await page.locator('.metal-cursor').getAttribute('data-mode'), 'action');
        await emblem.evaluate(node => { node.disabled = true; });
        await page.waitForFunction(() => document.querySelector('.metal-cursor').dataset.mode === 'disabled');
        await emblem.evaluate(node => { node.disabled = false; });
        await page.waitForFunction(() => document.querySelector('.metal-cursor').dataset.mode === 'action');
        await page.mouse.down();
        assert(await page.locator('.metal-cursor[data-press]').count());
        await page.mouse.up();
        assert.equal(await page.locator('.landing').getAttribute('data-discovery'), 'silver');
        assert.match(await page.locator('#emblem-status').textContent(), /Emblem illuminated/);
        const edition = page.locator('.brand__year-trigger');
        await edition.focus();
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('.landing').getAttribute('data-discovery'), 'edition');
        assert.match(await page.locator('#emblem-status').textContent(), /2027 edition/);
        await page.evaluate(() => {
            document.dispatchEvent(new Event('visibilitychange'));
            Object.defineProperty(document, 'hidden', { configurable: true, value: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        assert.equal(await page.locator('html').evaluate(node => node.style.getPropertyValue('--ambient-play-state')), 'paused');
        assert.equal(await page.locator('.landing').getAttribute('data-discovery'), null);
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { configurable: true, value: false });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await page.route(new URL(buildPaths.discovery, build.url).href, async route => {
            await new Promise(resolve => setTimeout(resolve, 400));
            await route.continue();
        }, { times: 1 });
        await openReceiver(page, true);
        await page.locator(readFrequency).hover();
        assert.equal(await page.locator('.metal-cursor').getAttribute('data-mode'), 'grab');
        assert.equal(await page.locator('.metal-cursor').evaluate(node => node.parentElement.id), 'doomsday');
        await page.mouse.down();
        assert.equal(await page.locator('.metal-cursor').getAttribute('data-mode'), 'grabbing');
        await page.locator(readFrequency).dispatchEvent('pointercancel', { pointerType: 'mouse' });
        await page.waitForFunction(() => document.querySelector('.metal-cursor').dataset.mode === 'grab');
        await page.mouse.up();
        await page.locator('[data-scan-copy]').hover();
        await page.waitForFunction(() => ['text', 'progress'].includes(document.querySelector('.metal-cursor').dataset.mode));
        assert.match(await page.locator('[data-scan-copy]').evaluate(node => getComputedStyle(node).userSelect), /^(auto|text)$/);
        const scanCursor = await page.locator('.receiver__message').evaluate(message => {
            const tuner = document.querySelector('#carrier-frequency');
            tuner.value = '715';
            tuner.dispatchEvent(new Event('input', { bubbles: true }));
            const box = message.getBoundingClientRect();
            message.dispatchEvent(new PointerEvent('pointermove', {
                bubbles: true, pointerType: 'mouse', clientX: box.x + 6, clientY: box.y + 6
            }));
            return document.querySelector('.metal-cursor').dataset.mode;
        });
        assert.equal(scanCursor, 'progress');
        await page.waitForFunction(() => !document.querySelector('.doomsday').hasAttribute('data-scanning'));
        await page.locator('[data-scan-copy]').dblclick({ position: { x: 14, y: 9 } });
        assert(await page.evaluate(() => getSelection().toString().length > 0));
        await page.locator('[data-scan-copy]').evaluate(node => { node.dataset.cursor = 'help'; });
        await page.locator(readFrequency).hover();
        await page.locator('[data-scan-copy]').hover();
        assert.equal(await page.locator('.metal-cursor').getAttribute('data-mode'), 'help');
        await page.emulateMedia({ forcedColors: 'active' });
        await page.waitForFunction(() => !document.documentElement.hasAttribute('data-metal'));
        await page.emulateMedia({ forcedColors: 'none', reducedMotion: 'reduce' });
        await page.keyboard.press('Escape');
        await page.locator('.doomsday').waitFor({ state: 'hidden' });
        await emblem.click();
        assert.equal(await emblem.evaluate(node => getComputedStyle(node).transitionDuration), '0s');
        assert.match(await page.locator('#emblem-status').textContent(), /Emblem illuminated/);
        await page.locator('.landing__replay').click();
        assert.equal(await page.locator('.intro').getAttribute('data-stage'), 'gate');
        await page.locator('.intro__enter').press('Enter');
        await page.locator('.intro').waitFor({ state: 'hidden' });
        assert.equal(await page.locator('.intro__video').getAttribute('src'), null);

        async function countdownAt(date) {
            await page.clock.setFixedTime(new Date(date));
            await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
            return page.locator('.countdown__value').allTextContents();
        }
        assert.deepEqual(await countdownAt('2027-01-28T03:28:57Z'), ['01','01','01','03']);
        assert.deepEqual(await countdownAt('2027-01-29T04:29:59.250Z'), ['00','00','00','01']);
        assert.deepEqual(await countdownAt('2027-01-29T04:30:00Z'), ['00','00','00','00']);
        assert.equal(await page.locator('.countdown__status').innerText(), 'COUNTDOWN COMPLETE');
        assert.equal(await page.locator('.countdown__dial').getAttribute('aria-live'), 'off');
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await countdownAt('2027-01-29T04:29:30.250Z');
        await page.clock.setFixedTime(new Date('2027-01-29T04:29:31.250Z'));
        await page.waitForFunction(() => {
            const seconds = [...document.querySelectorAll('.countdown__value')].at(-1);
            return seconds.textContent === '29' && seconds.getAnimations().length > 0;
        });
        await openReceiver(page);
        assert.deepEqual(await countdownAt('2027-01-29T04:29:34.250Z'), ['00','00','00','29']);
        await page.keyboard.press('Escape');
        await page.locator('.doomsday').waitFor({ state: 'hidden' });
        assert.deepEqual(await page.locator('.countdown__value').allTextContents(), ['00','00','00','26']);
        measurements.countdown = { testedTimezone: 'America/Los_Angeles', cutoff: '2027-01-29T04:30:00Z' };
        test.clean();
    } finally {
        await test.context.close();
    }

    const touch = await open(390, 844, { touch: true });
    try {
        await touch.page.addInitScript(key => sessionStorage.setItem(key, '1'), sessionKey);
        await touch.page.goto(build.url);
        await touch.page.locator(clue).waitFor();
        assert.match(await touch.page.locator('.scenery__drift').evaluate(node => getComputedStyle(node).animationName), /afterlight/);
        await touch.page.locator('.brand__button').tap();
        assert.equal(await touch.page.locator('.landing').getAttribute('data-discovery'), 'silver');
        await touch.page.locator('.brand__year-trigger').tap();
        assert.equal(await touch.page.locator('.landing').getAttribute('data-discovery'), 'edition');
        assert.equal(await touch.page.locator('.metal-cursor[data-visible]').count(), 0);
        touch.clean();
    } finally {
        await touch.context.close();
    }

    const invalid = await open(390, 844, { touch: true, reducedMotion: 'reduce' });
    try {
        await invalid.page.route(new URL(buildPaths.teaser, build.url).href, async route => {
            const response = await route.fetch();
            const source = await response.text();
            const fixture = source.replace('2027-01-29T10:00:00+05:30', '2027-01-29T10:00:00+04:30');
            assert.notEqual(source, fixture, 'Countdown configuration not found in teaser chunk');
            await route.fulfill({ status: response.status(), contentType: 'text/javascript', body: fixture });
        });
        await invalid.page.goto(build.url);
        await invalid.page.locator(clue).waitFor();
        assert.equal(await invalid.page.locator('.countdown').getAttribute('data-state'), 'pending');
        assert.deepEqual(await invalid.page.locator('.countdown__value').allTextContents(), ['––','––','––','––']);
        assert.equal(await invalid.page.locator('.countdown__dial').getAttribute('aria-hidden'), 'true');
        invalid.clean();
    } finally {
        await invalid.context.close();
    }
}

export async function checkDiscovery(helpers) {
    await landingInteractions(helpers);
    console.log('Landing pointer/touch/keyboard lighting, cursor modes and top-layer placement, reduced motion, and IST cutoff verified.');
    await discoveryJourney(helpers);
    console.log('Doomsday journey passed across all nine frequencies, nine diagnostic tiers, terminal commands/history, gate progression, timed finale, focus and retained state.');
    await storageAndViewport(helpers);
    console.log('Malformed, incomplete and blocked local storage, out-of-order fragments and short visual viewport verified.');
    if (helpers.reference) {
        await restoredViews(helpers);
        console.log('Compared the original and migrated broadcast, receiver, terminal and revelation in matched portrait screenshots.');
    }
}
