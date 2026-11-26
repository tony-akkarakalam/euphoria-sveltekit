# EUPHORIA feature parity checklist

**84 verifiable parity requirements.** Each checkbox counts once, including where related behaviors share a test. Leave boxes open until verified in the SvelteKit implementation. Use the current checkout and latest 2027 screenshots as the baseline. Expected pre-existing limitations and improvements are described in [the source audit](./MIGRATION_AUDIT.md) and [the architecture](./ARCHITECTURE.md).

## Phase 2 results

The game, practice, server-ranked mode, local PostgreSQL relay, identity, recovery, shared board and legacy import are implemented. Checks left open below include remaining combinations, staging and physical-device gates. Start game always runs practice, even on an authenticated browser. Start ranked flight is the explicit opt-in to server issuance. [Phase 2 implementation and evidence](./PHASE_2_REPORT.md)

## Phase 1 results

Phase 1 checks passed locally on the production SvelteKit build in Chrome 158. The original Phase 1 acceptance results are retained here as baseline evidence. Later checks below record the scope added in Phase 2.

Evidence for checks 01–22 includes the 11-viewport gate/landing comparison, the four sampled handoff poses, the requested delay and failure scenarios, the countdown cutoff and inputs for both pointer types. Evidence for checks 23–34 includes nine receiver positions, all nine diagnostic tiers, all seven terminal commands, three storage failure fixtures and four matched Doomsday views. See the [implementation report](./PHASE_1_REPORT.md), [Chrome suite log](./testing/evidence/phase-1/chrome.log), and [measured comparisons](./testing/evidence/phase-1/results.json).

### Phase 1.1 loading stability

Checks 01, 03, 06, 08–13 and 20 were repeated with timing measurements. A held boot script and client module reproduced the first-paint block and logo opacity reset. The five-second late-module case reproduced the landing being covered again. Delayed fonts reproduced visible width changes, and delayed media reproduced a hard poster update and an incomplete first portrait presentation. The gate and landing now use their original glyphs from the first stylesheet, and the first visible portrait film frame includes the backdrop. The guard still releases the landing, and Replay becomes available when the client is ready.

The targeted run passed cold visits, a normal refresh, a cache-disabled hard refresh, same-origin navigation/back, a throttled connection, delayed boot/entry/font/poster/video, the video-frame callback fallback, and reduced motion on desktop and emulated mobile. The full Chrome regression passed 30 screenshot comparisons across the 11 viewports and the receiver, terminal, saved progress and timed revelation checks. Physical devices and deployed cache/proxy behavior remain open. [Phase 1.1 findings and changed files](./PHASE_1_REPORT.md#phase-11--intro-flicker-and-loading-stability) · [Stability results](./testing/evidence/phase-1.1/after/results.json) · [Full Chrome rerun](./testing/evidence/phase-1.1/parity/chrome.log)

## A. Intro and cinematic handoff

- [x] **01 — Page and gate identity.** On first paint compare title, social metadata, favicon, Edition 09 · 2027, official single emblem, decorative centered RAJAGIRI in Anton, entry wording and Skip at 320 × 568, 568 × 320 and 1920 × 1080.
- [x] **02 — Deliberate entry.** Mouse, tap, Enter and focused Space each start one muted inline playback. Repeated actions cause one start. Click/tap/drag/double-click during film cannot select Skip or open native controls/fullscreen.
- [x] **03 — Session and refresh.** Fresh tab context, pre-completion refresh, natural completion and completed-session refresh match the original storage semantics. Denied storage still allows the full visit.
- [x] **04 — Replay.** Replay from landing directly starts film under normal motion, restarts from the beginning and runs the same reveal. Repeat cycles clear stale media, observers and timelines.
- [x] **05 — Skip and focus.** Test gate, mid-film and mid-reveal Skip, Escape, and noncontrol Space. Focus goes to Skip during film, then the landing heading. Keyboard stays inside the open modal.
- [x] **06 — Early/late initialization.** Delay or block entry JS. A module arriving before the deadline activates the painted gate without restarting it. At five seconds the fallback landing becomes readable and a later module leaves it visible while enabling Replay. The legacy game link remains visible in the static fallback.
- [ ] **07 — Native capability fallback.** Remove `showModal()` and verify the intro inline layer, focus wrap, landing inertness, Escape and Replay. Confirm Doomsday availability and game capability messaging follow the documented browser capability contract. **Phase 1 partial.** Inline intro, focus wrap, inert landing, replay and hidden Doomsday trigger verified with showModal disabled. Last Signal capability messaging is deferred.
- [x] **08 — Media selection and request order.** Inspect network to verify no film before interaction, correct 720p versus 1080p H.264 probes on compact and constrained connections and VP9 with both profiles unavailable. Verify one selected source, local poster and portrait/landscape framing.
- [x] **09 — Visible film and stalled playback.** Check natural duration, correct inline portrait reflection from the same decoder at ≤12 fps, rotation and hide/resume. Delay media 5.2 s and force waiting/error/denied play beyond the 12 s visible budget. Verify fallback without deadlock.
- [x] **10 — Normal GSAP handoff.** Compare time-sampled natural end, held-frame, gate and poster paths. Match darkness .42/.58 s, emblem .79 s, glint 1.20 s, rising settle 1.94–3.10 s, headline 3.00 s, dial 3.54 s and controls through 4.26 s. Compare desktop/phone geometry, gradients, crop, easing and safe positioning.
- [x] **11 — Fallback handoff.** Delay GSAP 2.6 s, block CSSPlugin and inject setup failure. Verify animated WAAPI using the same storyboard after the 440 ms import deadline, visibility pause, static exit when both engines are unavailable and no duplicate completion.
- [x] **12 — Motion and diagnostics.** Reduced motion bypasses the initial gate and media requests. Check static Replay and live preference changes. Under `?intro-debug=1`, verify bounded local diagnostic events for feature checks, bypass, film and timeline paths with no external traffic.

## B. Landing, countdown and cursor

- [x] **13 — Landing composition.** Compare emblem, year, exact announcement and supporting copy, atmospheric gradients, frame and WebP background switches at matching viewport and color scheme.
- [ ] **14 — Entry links and safe layouts.** Replay, direct game and bottom-right signal controls fit and remain individually reachable at desktop, tablet, narrow portrait and 568 × 320 coarse landscape, respecting safe areas and contained scroll. **Phase 1 partial.** All three controls fit without overlap at 11 matched viewports. The legacy game URL is preserved; its route is deferred.
- [x] **15 — Pointer and focus lighting.** Mouse parallax and masked emblem response track the pointer without runaway work, then reset when leaving or hidden. Focus highlight preserves geometry and keyboard visibility.
- [x] **16 — Silver discovery.** Activate emblem by mouse, touch and keyboard. Compare silver sweep, scenery light and live “Emblem illuminated” feedback, including static reduced-motion treatment.
- [x] **17 — Edition discovery.** Activate 2027 to compare bronze lighting, warm year/edge highlights and live announcement. Verify coarse-pointer atmospheric drift and pause/reset behavior.
- [x] **18 — Signal clue.** Verify three-bar clue, finite two-cycle carrier leak, hover/focus, reduced-motion static visibility and deliberate activation.
- [x] **19 — Timezone and boundaries.** Test 29 January 2027 10:00 Asia/Kolkata (04:30 UTC) from a different device time zone. Verify four correct units, last second, all zeroes, “COUNTDOWN COMPLETE” and invalid date/offset pending state.
- [x] **20 — Countdown visuals and lifecycle.** Compare padded/shrinking digits, fixed geometry, digit transitions, quiet timer/live state announcements, no rolling during handoff or reduced motion, and drift-free resume after dialog/hidden tab.
- [x] **21 — Metallic cursor states.** Verify rest, link/action, text, disabled, range grab/grabbing, wait/progress and supported help state, trail decay, press ring and top-layer placement without suppressing native selection.
- [x] **22 — Native cursor fallback.** Switch to touch, forced colors or reduced motion, and exercise blur, drag cancel and viewport exit. Native pointer/tap/focus behavior remains available, with no persistent global hidden cursor.

## C. Doomsday

- [x] **23 — Broadcast.** Open from landing, verify fictional emergency label, 7X/2026 identifier, relay-margin clue, exact entry text and game link. Return/Escape restores launcher focus and landing work.
- [x] **24 — Navigation and timing.** Verify Broadcast ↔ Receiver, gated Terminal and Revelation buttons, scroll reset, panel headings and visible focus, backdrop/stagger/close timing, reduced motion and hidden-tab handling.
- [x] **25 — Receiver interaction.** Native 71.2–72.0 MHz range supports keyboard steps, touch slide, strength and labeled live scan state. At 340 ms settle, the latest input alone is processed.
- [x] **26 — Carrier mapping.** Test both ends of 71.3–71.4, 71.6–71.7 and 71.9–72.0, and quiet 71.2/71.5/71.8. Verify Warning/Coordinates/Key copy, repeated-value deduplication and out-of-order recovery.
- [x] **27 — Progressive hints.** Reach all three hint tiers for each next missing fragment via quiet scans. Compare note copy, archive footnotes and narrow scroll/accessibility. Reload and verify the correct next diagnostic.
- [x] **28 — Receiver cancellation.** Change view, close and hide during a scan. Verify cancellation, paused message and explicit frequency adjustment to resume.
- [x] **29 — Terminal access and layout.** Coordinates alone unlock it. Check fine-pointer input focus, coarse-pointer heading focus, keyboard opening, short visualViewport resize, command length and contained transcript scrolling.
- [x] **30 — Terminal informational commands.** Verify `help`, `status` and `scan` output at incomplete, sealed, restored and complete states, with gated command discovery and context records.
- [x] **31 — Terminal interaction.** Check case/whitespace normalization, empty input, varied contextual rejections, text-safe rendering, bounded 24-row transcript and bounded 32-entry Up/Down history with draft restoration. Verify `clear` and `exit`.
- [x] **32 — Decrypt and handshake.** Reject early `decrypt` and early `euphoria`. After all fragments, show the decrypted output and restored clue, then unlock the voluntary finale through the handshake.
- [x] **33 — Revelation.** Verify both verbatim lines and light/emblem/seam/glint/action cues, Replay, instant reduced-motion interpretation and Return. Check clipping and line wrap at narrow and short sizes.
- [ ] **34 — Local progression and recovery.** Verify saved access after reload, app-compatible continuation after entry through game, correct normalization for malformed progress/diagnostics, and in-memory progress with denied storage. **Phase 1 partial.** Verified reload persistence, diagnostic normalization, out-of-order progression and blocked local storage. Return through the game route is deferred.

## D. Last Signal lobby, controls and lifecycle

- [x] **35 — Navigation and lobby order.** The original bookmark, both launch links, Return to Euphoria, and matched lobby order and geometry were verified on loopback, including the `/euphoria` base.
- [x] **36 — Survey composition.** The rendered survey canvas matched the original pixel for pixel across the 11-viewport matrix. Account loading operates independently of the survey, and practice was available with the relay offline.
- [ ] **37 — Input defaults and preferences.** Coarse → Joystick, fine → Keys unless stored valid preference. Verify both radio groups synchronize and denied storage preserves an in-visit choice.
- [ ] **38 — Focus and radio geometry.** Toggle modes by label, radio arrows, touch and keyboard on desktop, 320 × 568 and 568 × 320. Document remains stationary, actual focus outline is visible and scroll stays in the owning container.
- [ ] **39 — Joystick directions.** Exercise eight captured directions, between-sector blending, deadzone, thumb extent and snapback with mouse/touch, including outside bounds and pointer cancel.
- [ ] **40 — Keys and D-pad.** Exercise arrows/WASD and eight touch targets, simultaneous keys/pointers, diagonals, opposite cancellation, pad precedence and focused Space/Enter activation.
- [ ] **41 — Input release and switching.** Chrome verified label-driven switching on pause, joystick release, D-pad cancellation and resumed flight. Exhaustive simultaneous pointer, physical blur and saved-mode permutations remain open.
- [ ] **42 — Flight layout and HUD.** Open full-window dialog, focus canvas and inspect Score, Survival, Energy, Combo, Hull, Best, feedback and mode label. Compare stage fit and rail positions across DPR, portrait, short landscape and resize.
- [ ] **43 — Pause and resume.** Chrome verified the button, P, Escape and a synthetic visibility change. The HUD remained stable while paused and resumed on demand. Physical backgrounding and blur behavior remain open.
- [x] **44 — End, return and restart.** End Run, Return, restart from results, focus restoration and canceled input were verified across all 11 Chrome viewports.
- [x] **45 — Natural game over and results.** Seed 1 reached `Transmission lost` in the original and migrated game. Points, survival and energy matched, and Restart restored all three hull sections.
- [ ] **46 — Independent practice.** Practice with the relay offline and while authenticated passed. The browser confirmed practice issues no ranked request. Denied game storage and an induced failed-ranked start still need browser tests.
- [ ] **47 — Ranked UI.** Start ranked flight explicitly requests server issuance for a signed-in pilot. Start game remains independent practice, including while signed in. Local Chrome verified ranked start, verification, accepted points and the board update. Forced network failure during submission and the 18,000-tick live UI transition remain open.
- [ ] **48 — Rendering lifecycle.** Inspect game frame pacing, chart/ship/hazards/pickups/shield visuals, reduced-motion handling and teardown during modal close/restart. Canvas-unavailable state keeps lobby accessible.

## E. Game model

- [x] **49 — Initial state and coordinate space.** Model 1 retains the logical 720 × 900 field and matches the legacy seed, ship, hull and first-wave initialization in the original-state fixtures.
- [x] **50 — Time and steering.** The fixed 30 Hz engine produced identical simulation states under 30, 60, 90, 120 and 144 Hz frame schedules and after a clock reset for pause. Frame interpolation remains in the renderer.
- [x] **51 — Movement.** Verified integer acceleration/deceleration, diagonal and straight limits and bounds in the model suite.
- [x] **52 — RNG and patterns.** Legacy JavaScript state fixtures match the RNG state and ordered objects at four checkpoints for each of two seeds.
- [ ] **53 — Difficulty progression.** Model tests cover increasing rock count/cadence and checkpoints across the initial waves. Exhaustive warning marker timing and all eight difficulty boundaries remain open.
- [ ] **54 — Collection and score.** Assert energy pickup collision and 100 × combo, ×5 cap, chain up to 180 ticks, reset and survival points at 12/s using floor arithmetic.
- [ ] **55 — Shield.** Assert bronze pickup on every sixth wave, expiry at 180 ticks, one-hit absorption and shield visuals.
- [ ] **56 — Impact and immunity.** Compare radius+12 threshold, immunity for 36 ticks, shield/hull outcomes, combo reset and no further model steps after hull zero.
- [ ] **57 — Near-miss scoring.** Assert +30 per asteroid once, directional/immune requirements and collision/graze boundary fixtures.
- [x] **58 — Trace format.** Unit fixtures verify integer steering and adjacent segment compaction. Chrome controls feed the shared steering enum, and the browser’s recorded ranked flight was accepted by the deterministic server.
- [x] **59 — Fixed replay parity.** All 24 original seeded PHP replay vectors and eight JavaScript state checkpoints match. The fixture set includes fatal-collision outcomes and collected energy.
- [ ] **60 — Verification window.** Test valid End Run, playback exactly up to 18,000 ticks, UI transition beyond it with no submit, and server rejection of traces continuing after death.
- [ ] **61 — Feedback and presentation separation.** Check 26-tick messaging for collection, charge, graze, shield impact and hull loss. Reduced-motion rendering does not alter the model/result.

## F. Pilot identity, ranked API and data

- [x] **62 — Register.** The integration suite verified constrained names, case-insensitive parallel uniqueness, stable-format IDs, a one-time credential and a protected session. The local HTTPS configuration enables Secure cookies.
- [ ] **63 — Recovery receipt.** Validate shown-once copy, focus, text contents, filename, mouse/touch download, failure status, immediate clearing on acknowledgment/sign-out and object-URL cleanup.
- [ ] **64 — Recover legacy identity.** A synthetic PHP `$2y$` fixture recovered, rehashed and recovered again with its original credential. A new Recovery Record worked in an independent Chrome context. A credential from the copied reference's real pilots was unavailable for a rehearsal login.
- [ ] **65 — Session lifecycle.** SameSite, HttpOnly, Secure configuration, `/euphoria` cookie scope, the eight-session cap, rotation, sign-out and cross-origin rejection passed locally. A production-origin cookie and real browser continuity remain open.
- [x] **66 — Read endpoints.** Verified guest and authenticated board/profile, personalized no-store responses, intended public fields and compatibility dispatch.
- [ ] **67 — Global and private records.** Verify loading/empty/offline states, top ten ordering, equal-score tick/date/ID tie rules, current pilot highlight, own rank beyond ten, profile and eight ordered recent rounds in UTC.
- [ ] **68 — Ranked issuance and limits.** Authentication, signed seed and version, TTL, stored claims and ten-per-minute pilot issuance passed. Production-origin and high-volume IP quota tests remain open.
- [x] **69 — Server-only scoring.** The server rejected client score fields, invalid traces, too-short and too-fast runs, and replayed the valid reference input to obtain the accepted score.
- [x] **70 — Run rejection and consumption.** Local relay checks covered format, expiry, ownership, version, size, noncanonical and post-death steering, a too-short duration, and the distinction between prevalidation failure and binding-attempt consumption.
- [ ] **71 — Transaction integrity.** Same-run concurrency yielded one 200, one 409 and one persisted record. The test confirmed best and history after acceptance. Staging concurrency across distinct same-pilot runs and mid-transaction fault injection remain open.
- [ ] **72 — Request boundary and throttles.** Method, explicit Origin, Fetch Metadata, JSON/depth/media/body limits, pilot and recovery quotas, no-store and the generic database 503 passed locally. Reverse-proxy trust and streamed timeout tests remain open.
- [x] **73 — Snapshot import.** Local reference copy and synthetic tie rehearsal verified valid identities, compatible hashes, best/recent order, a best outside recent, duplicate and invalid input detection, and repeat safety.
- [ ] **74 — Active session/run cutover.** Rehearse drain or expiring legacy HMAC bridge, original session cookie where available, valid receipt recovery, single live writer and intentional rate bucket/key treatment.
- [ ] **75 — Service outage.** An unavailable database returned a generic 503 while both public pages remained reachable. Non-JSON relay fixtures kept practice working on desktop and mobile. Mid-flight connection loss and committed-result recovery from a lost response remain open.
- [ ] **76 — Backup and rollback.** A PostgreSQL archive from the local rehearsal was restored to a second empty local database with matching counts. Staging restore controls and operational rollback after live writes remain open.

## G. Release and cross-device acceptance

- [ ] **77 — Visual and accessibility matrix.** Compare reference captures at 320 × 568, 360 × 640, 375 × 667, 390 × 844, 430 × 932, 568 × 320, 768 × 1024, 1366 × 768, 1440 × 900 and 1920 × 1080. Add 320 × 640 Broadcast and constrained viewport tests, keyboard focus, screen reader and OS zoom. **Phase 1 partial.** Verified 11 matched Chromium viewports, receiver and terminal accessibility semantics, focus and simulated short visual viewport. Native screen reader and zoom/device acceptance remain open.
- [ ] **78 — Physical/browser matrix.** Test desktop Chrome, Edge and Firefox, real Safari/iOS and Android, and available Windows/Android smartboard modes. Include portrait rotation, mobile keyboard, physical controls, save dialog and reduced motion. **Phase 1 partial.** Chrome interaction and visual coverage plus Edge subdirectory delivery passed locally. Physical devices, Firefox, WebKit and smartboards remain open.
- [ ] **79 — Production security.** Validate HTTPS, redirects, proxy trust, CSP/hydration/GSAP/download compatibility, nosniff, no-referrer, frame and permission restrictions, and private path denial. Review bundle/export for private data and secrets. **Phase 1 partial.** Verified local nonce CSP, specific screen-reader announcer style hash, response headers, same-origin asset delivery and private-path denials. Production TLS and proxy checks remain open.
- [ ] **80 — Production inventory and hosting.** Verify asset formats, dimensions, MIME, font/license notices and optimized media, old URL/base-path behavior, no runtime masters, reproducible build and adapter health. Test actual college-origin/proxy rules and database connectivity. **Phase 1 partial.** Verified the optimized asset inventory by SHA-256, local fonts/licenses, MIME and ranges, a clean Node build and the /euphoria prefix in Edge. College hosting and backend connectivity remain open.
- [ ] **81 — Media and animation performance.** Reproduce cold/warm and delayed conditions with recorded gate-ready, first frame, stalls, frame drops and handoff times. Check byte ranges, decoder paths and traces on the same test conditions as reference. **Phase 1 partial.** Verified request ordering and injected entry, GSAP and 720p delays, the 12-second watchdog, codec fallbacks and sampled handoff timing. Host and physical decoder performance remain open.
- [ ] **82 — Web and renderer performance.** Completed eight matched local cold/reload and CPU/network samples, with FCP, LCP, CLS, local Event Timing, script, request and frame measures. Doomsday delayed, failed and timed-out fonts passed. Physical sustained late-wave performance and deployed Web Vitals remain open.
- [ ] **83 — API capacity and privacy.** Measure p50/p95/p99 for ranking, session verification and replay with representative volumes and parallel writes. Verify bounded CPU, sanitized logs, private backups and consistent score state after fault injection.
- [ ] **84 — Full navigation and regression.** Verify direct and deep URLs, refresh, back/forward, same-session Replay, optional Doomsday progression, practice and ranked recovery on the clean production build under the real deployment base. **Phase 1 partial.** Verified fresh and completed-session reload, replay and optional Doomsday progress on the production teaser. Game, ranked services and public deployment remain open.
