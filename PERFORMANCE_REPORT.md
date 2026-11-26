# Phase 2 performance and loading

## Cold Doomsday fonts

Chrome emulation at 390 × 844 reproduced the fallback-font flash with the three standalone font responses held. The broadcast heading was already visible at 163 CSS px high. Once the exact fonts arrived, its height dropped to 81.5 CSS px. The trigger now warms those faces on keyboard focus or mouse hover. Activation requests the same local faces alongside the Doomsday controller. If retrieval or decode fails, or exceeds 1.8 seconds, the current opening keeps a consistent readable fallback. Fonts that finish after the deadline can be used on the next opening. The first teaser paint never waits on Doomsday fonts. [Before capture](./testing/evidence/phase-2/easter-font/before-first.png) · [After capture](./testing/evidence/phase-2/easter-font/load-settled.png) · [Measurements](./testing/evidence/phase-2/easter-font/after.json)

The intro and landing keep the original CSS-embedded first-screen glyphs from Phase 1.1. The game route preloads the three full local faces it uses. Each variable face is shared across the original weights used by the game, registration, recovery, board and dialogs. The eight direction buttons retain the original system-font arrows. The emblem preload, `<img>` and CSS mask share the public URL and anonymous request mode. Chrome's production delivery test verifies one emblem transfer. Video and GSAP remain deferred, and neither Lenis nor ScrollTrigger is present.

## Game and relay measurement method

The original production export and SvelteKit build were served on loopback. Chrome desktop was 1366 × 768 with normal CPU. Mobile was 390 × 844 under 4× CPU slowdown, 150 ms latency and 200 kB/s down. Each version was measured in a new context and on reload, with the same empty-board fixture. The script records paint, LCP where emitted, layout shift, request transfer sizes, long tasks, observed interaction duration and 2.5 seconds of animation-frame cadence. These are local traces and exclude the backend from the visual comparison. [Raw game performance traces](./testing/evidence/phase-2/game-performance.json)

The painter module loads on the game route and creates the live renderer only on launch. The survey and flight share the chart and asteroid textures. Object compaction is in place with legacy ordering preserved. The HUD changes only when the relevant simulation state changes. Geometry is reserved and DPR is capped at two. Pausing or closing cancels frames and input capture. Browser animation intervals indicate local frame pacing. Physical handset FPS and sustained late-wave GPU capacity remain unmeasured.

| Fixture | FCP, cold / reload | LCP, cold / reload | Ready, cold / reload | Frame interval p95 |
| --- | ---: | ---: | ---: | ---: |
| Original desktop | 204 / 96 ms | 204 / 96 ms | 187 / 142 ms | 16.9–17.0 ms |
| SvelteKit desktop | 144 / 120 ms | 144 / 120 ms | 166 / 129 ms | 16.9–17.1 ms |
| Original constrained mobile | 952 / 812 ms | 952 / 812 ms | 1,632 / 1,523 ms | 16.9 ms |
| SvelteKit constrained mobile | 1,024 / 944 ms | 1,440 / 1,428 ms | 1,611 / 1,472 ms | 16.8 ms |

All eight local samples were around 60 frames per second. During the constrained 2.5-second interval, Chrome attributed 86–99 ms of script time to the SvelteKit runs and 130–136 ms to the original runs. These script totals include the instrumented interaction and frame sampling. SvelteKit constrained-mobile layout shift was 0.0000 cold and 0.0004 on reload, compared with 0.0006 on both original runs. The observed mobile launch Event Timing durations were 80/72 ms for SvelteKit and 112/88 ms for the original. Deployed INP needs a broader sample. The SvelteKit game transferred roughly 29 KB more observed resources in these matched loopback samples, and its constrained-mobile LCP was slower. Game measure and startup latency remain worth checking on the deployment host. Measured heap deltas vary across samples and the short trace cannot establish leak absence.

API measurements use an isolated PostgreSQL database and local HTTP. Board reads are bounded to the indexed top ten. The personal profile queries private history and exact own rank separately. Session expiry, rate buckets and submissions have independent indexes. The relay bounds request bytes, read deadlines, SQL waits, pool size, simultaneous recovery work and ranked replays. Twenty-one successful board requests measured 1.77 ms p50, 3.49 ms p95 and 6.78 ms p99. Eleven successful issuances measured 7.28 ms p50 and 9.40 ms p95. The accepted response from a duplicate-submission race took 61.45 ms. Two successful registrations took 247.56 ms and 309.30 ms, including scrypt and persistence. These figures include Node, HTTP and PostgreSQL on loopback. Thirty direct PostgreSQL top-ten reads, measured from the driver, took 0.206 ms p50 and 0.528 ms p95. [HTTP response times](./testing/evidence/phase-2/ranked-latency.json) · [Direct database measurements](./testing/evidence/phase-2/query-latency.json)

Four successful recovery requests took 213–300 ms, including one PHP bcrypt verification followed by a scrypt upgrade. [Recovery measurements](./testing/evidence/phase-2/recovery-latency.json)

Remaining measurements include deployed browser Web Vitals and sustained late-wave mobile play with thermal and GPU effects. Representative production data, connection and concurrency measurements require staging. The local tests do not establish global latency budgets.
