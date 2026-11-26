# Phase 1 implementation report

The SvelteKit foundation, cinematic teaser, countdown and Doomsday puzzle are implemented in the new workspace. Phase 1 follows the scope of the approved request. The Last Signal game and ranked services belong to later phases.

## Implementation

| Area | What shipped |
| --- | --- |
| Foundation | SvelteKit 2.70.4 with the Node adapter, Svelte 5 components, strict TypeScript, Vite, npm lockfile, build/check scripts and an automated Chrome/Edge test harness. The teaser renders its HTML server-side from a single route. A build-time base path supports same-origin subdirectory hosting. |
| Entrance and film | Original official emblem, Anton RAJAGIRI watermark, Edition 09 · 2027, gesture-based silent inline playback, viewport/network codec selection, portrait reflection, Skip, Replay and focus restoration. The small local classic boot script preserves first-paint gating and the five-second escape hatch. |
| Handoff and motion | Typed storyboard shared by GSAP 3.13.0 and Web Animations. The normal handoff is 4.26 seconds. Film end, held frame, gate and poster all use the authored scene with their corresponding initial state. When GSAP is slow or unusable, WAAPI takes over. Reduced motion, visibility handling and teardown apply throughout. |
| Landing | Original layered artwork, logo crop and masks, responsive type, keyboard and touch targets, finish focus, silver emblem discovery, bronze 2027 discovery, ambient scenery, and semantic metallic cursor. The countdown targets **29 January 2027 at 10:00 AM IST (04:30 UTC)** and retains the original validation, digit motion and zero state. |
| Doomsday | Broadcast, native range receiver with nine selectable frequencies, all three carrier pairs, progressive diagnostic clues, bounded text-only terminal and history, seven commands, and the optional timed revelation. Progress uses the original `euphoria.doomsday.v1` storage key and validation rules. The intro keeps `euphoria-teaser.intro.complete`. |
| Security and delivery | Same-origin local assets, CSP with a nonce for the SvelteKit bootstrap and a single style hash for its accessibility announcer, frame denial, nosniff, no-referrer and restricted permissions. No PHP, XAMPP, runtime CDN, player database or live player data. |

Svelte owns the page and panel structure. Typed controllers own media, focus, storage, animation and native input. The approved CSS cascade now makes one stylesheet request (50,092 decoded bytes), down from nine linked stylesheets in the reference. GSAP and the Doomsday controller are separate client chunks. First visit can load GSAP at the gate while video waits for the visitor. The reduced-motion landing requests the local emblem once on the wire and defers video, GSAP and the discovery controller. The browser may use the cached emblem again as a CSS mask. Five images, three encodes, the poster and four font/license pairs match the original by SHA-256. The master film, source background PNG, old wordmark, player data and backend are outside the teaser build.

The blocked-entry regression showed that SvelteKit could replace the initial HTML with a generic 500 when the teaser bundle failed before hydration. The landing route now reuses the original static teaser shell in its error boundary so the five-second guard can reveal useful content. The original production terminal contained a leading and trailing space in its pre-wrapped transcript. Restoring those spaces removed the layout discrepancy in its matched screenshot.

## Visual evidence

Each sheet shows the original production export on the left and the SvelteKit production build on the right. The test serves the reference through a read-only Node fixture. It compares the raw screenshots before producing compressed contact sheets and matches viewport, font readiness, test clock and motion state.

| View | Comparison |
| --- | --- |
| Portrait entrance and RAJAGIRI | [390 × 844 entrance](./testing/evidence/phase-1/gate-390x844.jpg) |
| Desktop entrance | [1920 × 1080 entrance](./testing/evidence/phase-1/gate-1920x1080.jpg) |
| Narrow and short landscape landing | [320 × 568 landing](./testing/evidence/phase-1/landing-320x568.jpg) · [568 × 320 landing](./testing/evidence/phase-1/landing-568x320.jpg) |
| Desktop landing | [1366 × 768 landing](./testing/evidence/phase-1/landing-1366x768.jpg) |
| Cinematic handoff | [Emblem](./testing/evidence/phase-1/handoff-emblem-1366x768.jpg) · [Reflection](./testing/evidence/phase-1/handoff-reflection-1366x768.jpg) · [Settling](./testing/evidence/phase-1/handoff-settling-1366x768.jpg) · [At rest](./testing/evidence/phase-1/handoff-at-rest-1366x768.jpg) |
| Portrait Doomsday | [Broadcast](./testing/evidence/phase-1/doomsday-broadcast-390x844.jpg) · [Receiver](./testing/evidence/phase-1/doomsday-receiver-390x844.jpg) · [Terminal](./testing/evidence/phase-1/doomsday-terminal-390x844.jpg) · [Revelation](./testing/evidence/phase-1/doomsday-revelation-390x844.jpg) |

The entrance and landing matched across 11 viewport sizes. In those 22 comparisons, zero pixels exceeded the test’s 18/255 per-channel change threshold. The largest mean per-channel error was under 0.05/255. The four desktop handoff poses at 0.86, 1.76, 2.25 and 3.12 seconds and the four restored portrait Doomsday views also matched at that threshold. The captured event clock and frame state were controlled for both builds. [Measured comparisons](./testing/evidence/phase-1/results.json)

## Test results

| Check | Result |
| --- | --- |
| TypeScript, development server and production build | `npm run check` reported zero errors and warnings. The Vite dev server returned HTTP 200 with the server-rendered RAJAGIRI gate. `npm run build` completed using the Node adapter. |
| Combined browser suite | `npm run test:teaser` exited successfully on the final production build. The checklist records 31 verified requirements and 53 open or partially verified requirements. |
| Chrome 158 · intro | Compared native 1080p H.264 handoff from natural completion. Verified 720p in portrait and on constrained connections, 5.2-second film delay, rotation, reflected canvas, replay, held frame, gate and poster exits, and two-stage Skip. |
| Chrome 158 · degraded startup | Verified delayed and blocked entry, delayed and unavailable GSAP, missing CSSPlugin, timeline construction failure, WAAPI visibility pause, static failure exit, missing native modal, WebM, playback refusal, a stalled stream, missing emblem, disabled JavaScript and denied session storage. |
| Chrome 158 · countdown and discovery | Verified digit motion, pause/resync, the exact IST cutoff in a Los Angeles browser, invalid-offset pending state, pointer lighting and cursor, nine frequencies, progressive hints, keyboard/touch input, command history, early-handshake rejection, restored state and the timed 4.83-second finale. |
| Local Node and Edge 158 | On the /euphoria build, verified same-origin SSR and asset paths, CSP and response headers, reduced-motion request ordering, and valid byte ranges for each of the three shipped films. Private state and PHP URLs returned 404. |

[Chrome test log](./testing/evidence/phase-1/chrome.log) · [Edge base-path measurements](./testing/evidence/phase-1/base-path/results.json) · [Updated parity checklist](./FEATURE_PARITY_CHECKLIST.md)

## Local operation

Run these commands from the new project. The browser suite uses an installed Chromium executable and starts temporary loopback servers.

```powershell
npm ci
npm run check
npm run build
npm run test:teaser
npm run dev
```

`npm run start` runs the built Node app. Set `EUPHORIA_BASE` before building when a deployment uses a prefix such as `/euphoria`. In production, configure the adapter's public `ORIGIN` and the reverse proxy at the actual HTTPS host. Set `EUPHORIA_REFERENCE` if the original export is outside `../test euphoria/build/site`, or `EUPHORIA_CHROMIUM` to use a different Chromium executable. Run `EUPHORIA_QA=layout`, `intro`, `discovery` or `delivery` through the environment to focus the browser suite. Use a separate `EUPHORIA_EVIDENCE` directory for focused runs to keep the full results intact.

## Remaining scope and environment limits

- Both Last Signal links retain `last-signal.html`. The route is absent from this Phase 1 build and returns HTTP 404 until Last Signal is migrated. Direct game navigation, practice, identity, ranks and PostgreSQL remain open in the checklist.
- Physical iOS and Android devices, Safari/WebKit, physical smartboards, native screen readers and the college HTTPS/proxy environment need verification. Chromium emulation covers the tested touch viewports and shortened visual viewport.
- Loopback delivery and injected delays provide comparative local evidence. They do not establish deployed Core Web Vitals, network latency or actual hardware decoding/compositing performance.

The original project's 1,531-file inventory fingerprint matched Phase 0, including the source, export and private storage. The work stayed in the new project. There was no Git commit, push or deployment.

## Phase 1.1 — Intro flicker and loading stability

This pass used production SvelteKit builds and the original production export on read-only loopback fixtures. The affected behavior also reproduced in the original. The recordings distinguish the page's startup, media and font timing from Svelte hydration errors. None of the tested normal flows reported a hydration error.

### Reproduction, cause and fix

| Reproduced symptom | Cause | Fixed behavior |
| --- | --- | --- |
| Delaying the head script for 1,250 ms left the intro markup unparsed, with no paint recorded at the checkpoint. | The classic script blocked the HTML parser on a separate network response. The five-second timer could only begin after that response. | The same small boot routine executes in the HTML with SvelteKit's CSP nonce. The gate or landing can paint without the former script request. The five-second recovery and no-JS landing are still available. |
| Under a held client module, the painted desktop emblem jumped from opacity 1 to .54 at mount. | The pre-hydration gate displayed a fully lit emblem. The .85-second exposure and silver pass only applied after the controller set the gate stage. | The first-paint gate and interactive dialog use the same animation declaration. At the sampled mount boundary the logo remained at opacity 1. The authored exposure and silver pass keep their original durations. |
| The five-second guard showed the landing, then a late module covered it again with the intro. | The guard removed the pending display class and left the automatic intro request in the DOM. The controller treated that request as current. | Recovery consumes the automatic request for that document. Late hydration leaves the landing usable and enables Replay. A deliberate Replay still starts the intro. |
| With Anton delayed, the desktop watermark changed width from 1187.4 to 1280.6 CSS px, with a layout-shift entry of .03036 at arrival. With the display and body faces held, the 390 px heading and countdown narrowed from 241.2 to 225.4 CSS px. An intermediate build using `font-display: optional` also reproduced a narrower Skip Intro on an ordinary cold mobile run. | Network font arrival changed the metrics of visible text. Chrome's short optional-font window could lock in the system fallback for the visit, even with preload. | Vite embeds the original first-screen glyphs for Anton, Big Shoulders Display, Hanken Grotesk and JetBrains Mono in the first stylesheet. The four WOFF2 subsets total 19,496 bytes before CSS encoding. The gate and landing no longer depend on separate font responses for their shipped copy. Full local fonts remain available for Doomsday and for characters outside the subsets. |
| A delayed poster left a flat media background and then switched to the image in one paint. The portrait video became visible with its ambient canvas still uninitialized. | The CSS background acquired the image whenever the resource finished. Native `playing` immediately exposed the video while the canvas waited for a separate frame callback. | The existing entrance plate covers the wait. A decoded poster joins through a short opacity transition using the reveal's .26-second poster beat and starts no additional playback delay. Film and the first portrait canvas sample publish together from the decoded-frame callback. Browsers without that API use an animation frame with current video data. A poster arriving after film presentation or reveal does not replace an active surface. The tested portrait video rectangle stayed at 390 × 366.6 CSS px. |

Playback still begins from the visitor's gesture. The film assets, viewport codec selection, 12-second visible-media watchdog, GSAP's 440 ms fallback deadline and 4.26-second reveal timeline are retained. There is one first-frame callback sequence per run, separated from the video promise and poster decode by abort-aware cleanup. On the measured mid-film skip, the controller recorded one reveal and one landing. GSAP still uses its shared loader and context cleanup. ScrollTrigger and Lenis are absent from the teaser.

Decoding the first frames of all three shipped films showed image detail from time zero and the same embedded brightness cut at about 125 ms. That cut is part of the film. The corrected startup concerns what the viewer sees while the decoder is waiting and when the portrait backdrop first appears. [Decoded opening-frame measurements](./testing/evidence/phase-1.1/decoded-opening-frames.log)

An intermediate throttled trace still recorded `.00617` of layout shift from the watermark and edition text just after first paint. The CSS-embedded faces use the browser's `font-display: block` decode policy for those glyphs. The plate, emblem and layout can paint while the inline font data decodes. The final throttled sample recorded `.00004` from the edition line and the emblem kept its original bounds. The full Doomsday fonts keep their prior `swap` behavior. [Intermediate layout attribution](./testing/evidence/phase-1.1/layout-attribution.json) · [Final measurements](./testing/evidence/phase-1.1/after/results.json)

### Files changed

- `src/app.html` now owns the nonce-authorized first-paint boot and guard. It retains the local emblem preload. The external `static/intro-boot.js` was removed.
- `src/lib/styles/intro.css` shares gate animation state, composites the decoded poster and references the local `src/lib/styles/anton-watermark.woff2` subset. Its glyphs come from the bundled Anton Regular under the existing SIL Open Font License. The test of a metric-adjusted local substitute still clipped in Chrome, so the final build uses the original outlines.
- `src/lib/styles/theme.css` scopes the original glyph subsets to the gate and landing. The three new `*-teaser.woff2` assets derive from the existing local faces and their SIL Open Font Licenses. `svelte.config.js` permits CSS-embedded fonts under `font-src`. The script and style CSP directives retain their prior restrictions.
- `src/lib/intro/IntroFilm.svelte`, `src/lib/intro/media.ts` and `src/lib/intro/controller.ts` own the poster element, frame publication and per-run teardown.
- `testing/intro-stability.mjs` records the timing and screenshots. `testing/verify-intro.mjs` updates the Phase 1 test that expected the delayed module to reopen the guard-released gate. It now checks that the landing stays visible and that Replay still works. The delayed and blocked-module cases remain part of the existing regression suite.
- `testing/verify-discovery.mjs` activates controls by keyboard for the settled portrait screenshots. During an earlier full run, one capture included Chrome's 44 × 44 native tap highlight and missed the pixel threshold. The same highlight was reproduced on both sites. It changed exactly 1,936 pixels and faded to the same background color. The separate interaction tests retain actual taps, including on the receiver and terminal, and the visual threshold is unchanged. [Tap-highlight repro](./testing/evidence/phase-1.1/tap-highlight.log)

### Tests and evidence

The targeted suite ran on Windows Chrome 158 at desktop 1366 × 768 and emulated mobile 390 × 844. It used fresh browser contexts, a normal reload, a CDP hard reload with cache disabled and same-origin navigation/back after completed intro. It also exercised 180 ms / 90,000 B/s throttling, the held boot response, client modules released both before and after the guard, standalone font holds for the gate and landing, a one-second simultaneous poster/video hold followed by ordered releases, a poster arriving after the film with native video-frame callbacks disabled, and reduced-motion startup. The targeted normal scenarios reported zero console, page and asset errors. [Stability log](./testing/evidence/phase-1.1/stability.log)

The TypeScript check passed with zero errors and warnings. The production build and full Phase 1 Chrome suite also passed. Chrome exercised normal H.264, WebM and poster paths, a 5.2-second video delay, the 12-second stalled-media exit, rejected playback, hidden-tab pause, rotation, Replay, skip, blocked entry, slow or missing GSAP, Web Animations, no JavaScript and denied storage. All 30 screenshots recorded zero pixels above the suite's 18/255 per-channel difference threshold. They cover gate and landing at the original 11 viewport sizes, four timed intro poses and four Doomsday views. All nine frequencies and nine diagnostic tiers, the seven terminal commands, bounded history, saved progress and the 4.83-second revelation passed in the same run. [Type check](./testing/evidence/phase-1.1/check.log) · [Build](./testing/evidence/phase-1.1/build.log) · [Regression log](./testing/evidence/phase-1.1/parity/chrome.log) · [Pixel comparison results](./testing/evidence/phase-1.1/parity/results.json)

Viewport matrix in CSS px is 320 × 568, 320 × 640, 360 × 640, 375 × 667, 390 × 844, 430 × 932, 568 × 320, 768 × 1024, 1366 × 768, 1440 × 900 and 1920 × 1080.

- [Before measurements](./testing/evidence/phase-1.1/before/results.json) · [Separate blocked-parser baseline](./testing/evidence/phase-1.1/before/boot-results.json) · [After measurements](./testing/evidence/phase-1.1/after/results.json)
- [Landing then reopened intro before](./testing/evidence/phase-1.1/before/svelte-guard-post-module.jpg) · [Landing remains visible after](./testing/evidence/phase-1.1/after/svelte-guard-post-module.jpg)
- [Interrupted media loading before](./testing/evidence/phase-1.1/before/svelte-delayed-film-waiting.jpg) · [Entrance plate while waiting after](./testing/evidence/phase-1.1/after/svelte-delayed-film-waiting.jpg) · [Original and updated timed reveal](./testing/evidence/phase-1.1/parity/handoff-settling-1366x768.jpg)

On the throttled sample the full emblem decoded around 8.5 seconds with its size and position reserved throughout. The completed-session desktop trace still recorded the landing wrapper narrowing as the embedded heading font decoded. The emblem, heading line height and countdown held their positions to within .02 CSS px in that trace. The initial countdown placeholders still update when the client starts. The bundled glyph sets cover the current gate and landing copy. New copy using other characters can use the full local faces and should be checked for font stability. The device on which the flicker was originally reported was unavailable. Physical iOS/Android, Safari/WebKit, browser GPU differences, assistive technology and deployed proxy/cache behavior remain unverified for this pass. The PHP reference is unchanged. The main EUPHORIA website and Phase 2 were outside the work, and nothing was committed or pushed.
