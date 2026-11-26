import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { chromiumOptions, serveBuild, serveReference } from './fixtures.mjs';

const evidence = process.env.EUPHORIA_AUDIT_EVIDENCE ?? 'testing/evidence/phase-2';
await mkdir(evidence,{recursive:true});
const app = await serveBuild('');
const original = process.env.EUPHORIA_QA_APP_ONLY === '1' ? null : await serveReference('../test euphoria/build/site');
const sites = original ? [['original', original], ['svelte', app]] : [['svelte', app]];
const browser = await chromium.launch(chromiumOptions());
const result = { browser:browser.version(), sampleSeconds:2.5, trials:[] };

try {
    for (const [site, host] of sites) {
        for (const constrained of [false,true]) {
            const viewport = constrained ? { width:390,height:844 } : { width:1366,height:768 };
            const context = await browser.newContext({ viewport, hasTouch:constrained, isMobile:constrained });
            try {
                const page = await context.newPage();
                await page.route(site === 'original' ? '**/api/index.php?*' : '**/api/last-signal/**', route =>
                    route.fulfill({status:200,json:{ranking:[],player:null}}));
                await page.addInitScript(() => {
                    window.profile = { paints:{}, lcp:null, shifts:0, longTasks:[], interactionMs:[] };
                    for (const type of ['paint','largest-contentful-paint','layout-shift','longtask']) {
                        new PerformanceObserver(list => {
                            for (const e of list.getEntries()) {
                                if (type === 'paint') window.profile.paints[e.name] = Math.round(e.startTime);
                                if (type === 'largest-contentful-paint') window.profile.lcp = Math.round(e.startTime);
                                if (type === 'layout-shift' && !e.hadRecentInput) window.profile.shifts += e.value;
                                if (type === 'longtask') window.profile.longTasks.push(Math.round(e.duration));
                            }
                        }).observe({type,buffered:true});
                    }
                    new PerformanceObserver(list => {
                        for (const entry of list.getEntries()) if (entry.interactionId) window.profile.interactionMs.push(entry.duration);
                    }).observe({ type:'event', durationThreshold:16, buffered:true });
                });
                const cdp = await context.newCDPSession(page);
                await cdp.send('Performance.enable');
                if (constrained) {
                    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
                    await cdp.send('Network.enable');
                    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:80000,connectionType:'cellular3g'});
                }
                for (const cache of ['cold','warm']) {
                    if (cache === 'cold') await page.goto(new URL('last-signal.html',host.url).href);
                    else await page.reload();
                    const start = page.locator('[data-start]:enabled');
                    await start.waitFor();
                    await page.evaluate(() => document.fonts.ready);
                    const readyMs = await page.evaluate(() => Math.round(performance.now()));
                    await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length > 0);
                    const loadMetrics = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
                    const load = await page.evaluate(ready => ({ ...window.profile, readyMs:ready,
                        paints:Object.fromEntries(performance.getEntriesByType('paint').map(e=>[e.name,Math.round(e.startTime)])),
                        requestCount:performance.getEntriesByType('resource').length,
                        transferBytes:performance.getEntriesByType('resource').reduce((total,e)=>total+e.transferSize,0) }),readyMs);
                    await start.click();
                    const frames = await page.evaluate(() => new Promise(resolve => {
                        const times = [];
                        const first = performance.now();
                        function sample(now) {
                            times.push(now);
                            if (now-first<2500) requestAnimationFrame(sample);
                            else {
                                const intervals = times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
                                const quantile = p => Number(intervals[Math.ceil(intervals.length*p)-1].toFixed(2));
                                resolve({fps:Number((intervals.length*1000/(now-times[0])).toFixed(2)),p50Ms:quantile(.50),p95Ms:quantile(.95),
                                    intervalsOver25Ms:intervals.filter(t=>t>25).length,simulationTime:document.querySelector('[data-elapsed]').textContent});
                            }
                        }
                        requestAnimationFrame(sample);
                    }));
                    assert.match(frames.simulationTime, /^0:0[1-3]$/);
                    const after = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
                    frames.scriptMs = Math.round((after.ScriptDuration-loadMetrics.ScriptDuration)*1000);
                    frames.heapDeltaBytes = after.JSHeapUsedSize-loadMetrics.JSHeapUsedSize;
                    frames.observedInteractionMs = await page.evaluate(() => window.profile.interactionMs);
                    result.trials.push({site,viewport,cache,cpuThrottle:constrained?4:1,latencyMs:constrained?150:0,load,frames});
                    await page.locator('[data-pause]').click();
                    await page.locator('[data-exit]').click();
                }
            } finally { await context.close(); }
        }
    }
    console.log(`${result.trials.length} ${original ? 'comparative' : 'application'} load and frame samples collected.`);
} finally {
    await writeFile(evidence+'/game-performance.json',JSON.stringify(result,null,2)+'\n');
    await browser.close(); await app.close(); await original?.close();
}
