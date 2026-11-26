# Phase 2 implementation report

Last Signal and the full PostgreSQL relay are implemented in the SvelteKit project. Local verification used a read-only copy of the original site, an isolated PostgreSQL 18.7 cluster, synthetic identities and Chrome. The supplied legacy snapshot was separately rehearsed. The public HTTPS service, database and authoritative production snapshot were outside this work.

## Phases 2A–2E

| Phase | Implementation and evidence |
| --- | --- |
| 2A · Last Signal practice | The original briefing, survey, prize copy, Canvas 2D art, HUD, joystick, keys, eight-way pad, game pause, ending and restart are ported. The splash artwork passes an exact Canvas image comparison. Model 1 retains all original hazards, spawn order, movement, hull/shield, pickups, combo, graze and survival rules. The original has no audio. Ranked availability does not gate practice. |
| 2B · Identity and recovery | PostgreSQL stores stable player IDs, uniqueness by ASCII name key, encoded recovery hashes and expiring session digests. Registration displays and downloads the credential once. A new browser can recover the same account. The verified PHP `$2y$` credential rehashes on successful recovery without changing the original recovery text. |
| 2C · Ranked gameplay | The server authorizes the pilot and seed, signs the run, verifies the canonical replay with the shared 30 Hz model, and consumes the run and records the score in one transaction. A unique run reference and row lock enforce one score. The new ranked key and rate key are separate. The private board/profile uses no-store responses. |
| 2D · Leaderboard and import | The indexed board preserves score, ticks, UTC milliseconds and ASCII pilot-ID ordering. The CLI validates a protected snapshot, fails before writes for unresolved rows or live runs, can retain compatible active session digests, atomically imports to an empty target and safely retries the same snapshot. The rehearsal and restore results are below. |
| 2E · Integration and hardening | The teaser and both game launch links reach the original bookmark. Practice and ranking have separate launch controls. Recovery, rate limits, ranked rejection and duplicate protections were exercised on real PostgreSQL. Doomsday waits for its authored fonts and can fall back on failure. Dependency remediation upgraded SvelteKit and its Node/Vite toolchain. [SvelteKit v3 migration guide](https://svelte.dev/docs/kit/migrating-to-sveltekit-3) |

The explicit practice launcher is a deliberate interaction decision. In the PHP-era client an authenticated browser tried to start a ranked run from either button. The practice button now stays independent even when a pilot is signed in. The original game artwork, layout, text and scoring rules were retained.

## Data rehearsal

The read-only source and its private copy matched by SHA-256 before import, and the source matched again afterward. The snapshot contained eight valid pilots, five eligible best entries, five eligible recent entries, one unexpired session digest and two expired runs. All five bests pointed to their matching recent flight, resulting in five physical records. There were zero invalid or duplicate entries. The database matched the complete legacy ordering. The identical rerun added zero rows. A synthetic 13-pilot run proved score, ticks, date and ID ties, own rank beyond ten, best-only history, a compatible cookie digest, duplicate detection and an idempotent repeat. An isolated `pg_dump` and `pg_restore` preserved counts in a second database. [Reference rehearsal log](./testing/evidence/phase-2/rehearsal.log) · [Synthetic tie test](./testing/evidence/phase-2/migration-ties.log) · [Backup and restore](./testing/evidence/phase-2/backup-restore.log)

The reference digest had no available browser token. The known credential compatibility and cookie continuity tests used synthetic credentials. Historical results had no archived inputs or seeds. Imported entries passed model-aware eligibility checks and retained their existing scores. To validate a production snapshot, confirm its write freeze, custody, counts, hash schemes, browser reachability and full board before switching the single writer. The legacy signing key was neither imported into the new service nor retired. [Migration and cutover plan](./DATA_MIGRATION_PLAN.md)

## Files and checks

| Area | Major files and components |
| --- | --- |
| Game | `src/routes/last-signal.html/+page.svelte`, `src/lib/game/LastSignalLobby.svelte`, `FlightDialog.svelte`, `controller.ts`, `controls.ts`, `art.ts`, `clock.ts`, `model-v1.ts`, `replay.ts`, `account.ts`, `relay-contract.ts`, `format.ts`, `last-signal.css`. |
| Relay | `src/routes/api/last-signal/[action]/+server.ts`, `src/routes/api/index.php/+server.ts`, `src/lib/server/relay/{http,db,identity,recovery,ranked,board}.ts`. |
| Data | `migrations/001_identity.sql`, `002_ranked.sql`, `003_legacy.sql`, `scripts/db-migrate.mjs`, `scripts/legacy-snapshot.mjs`, `scripts/import-legacy.mjs`. |
| Startup | `src/app.html`, `src/routes/+page.svelte`, `src/lib/EmblemArt.svelte`, `src/lib/doomsday/fonts.ts`, `src/lib/intro/controller.ts`, `src/lib/styles/{theme,doomsday}.css`. Framework-v3 path and import updates also touch the existing components, hooks, TypeScript and Vite configuration. |
| Verification | `testing/game-model.mjs` with two replay fixture sets, `game-browser.mjs`, `game-journey.mjs`, `relay-identity.mjs`, `relay-ranked.mjs`, `migration.mjs`, `easter-font.mjs` and `game-performance.mjs`. Existing teaser and intro-stability assertions are retained. Teaser delivery checks the public emblem URL and one image transfer. |

The compiled TypeScript check, build details, local performance samples and downloadable screenshots are linked below. [TypeScript output](./testing/evidence/phase-2/check.log) · [Production build](./testing/evidence/phase-2/build.log) · [Performance and loading report](./PERFORMANCE_REPORT.md) · [Feature parity checklist](./FEATURE_PARITY_CHECKLIST.md)

## Executed checks

- **Replay and model** passed 36 cases. These include 24 original PHP final replays, eight legacy JavaScript state checkpoints and focused movement, collision, score, compaction and frame-rate tests. [Model log](./testing/evidence/phase-2/model.log)
- **Identity and ranking** passed 33 identity HTTP checks, HTTPS cookie and wrong-media checks, an injected database-connection failure, and 55 ranked/board HTTP checks. Parallel registration admitted one spelling of a duplicate name. A concurrent submission race produced one 200, one 409 and exactly one stored score. [Relay log](./testing/evidence/phase-2/relay.log)
- **Chrome game** matched the original geometry and survey artwork across 11 viewport sizes. Both builds completed the same natural hull-loss run with matching points, survival and energy. The end-to-end journey exercised intro Skip, game navigation, registration, private receipt download, practice, independent mobile recovery, ranked play, duplicate rejection, refreshed history and sign-out. [Game checks](./testing/evidence/phase-2/game/chrome.log) · [Natural-result comparison](./testing/evidence/phase-2/game/svelte-natural-result.png) · [Verified result](./testing/evidence/phase-2/journey/verified-result.png)
- **Phase 1 and Phase 1.1** passed the full teaser suite with zero pixels above its comparison threshold in all 30 captures and 19 targeted loading cases across the SvelteKit and reference builds, with zero unexpected errors. The suite also reran the nine frequencies, nine diagnostic tiers, terminal, saved progress and timed revelation. [Teaser regression](./testing/evidence/phase-2/teaser/chrome.log) · [Intro stability results](./testing/evidence/phase-2/intro-stability/after/results.json)
- **Delivery and security checks** passed delayed, failed and stalled Doomsday font scenarios, a separate `/euphoria` game and API smoke with the correct scoped cookie, and a final npm audit that reported zero known advisories. [Doomsday font tests](./testing/evidence/phase-2/easter-font/chrome.log) · [Base-path smoke](./testing/evidence/phase-2/base-path.log) · [Dependency audit](./testing/evidence/phase-2/dependencies.log)

## Production gates

The project builds locally. Production acceptance still needs the authoritative protected snapshot, staged HTTPS and proxy headers, actual origin and cookie scope, representative database load and concurrency, monitoring and an agreed rollback process after writes. Safari/WebKit, physical iOS/Android and smartboards, system zoom and native screen-reader verification remain open. A deterministic server-verified replay does not attest to human control. Prize adjudication needs organizer review. [Deployment, restore and rollback instructions](./DEPLOYMENT.md) · [API, schema and replay format](./RELAY_API.md)

All edits stayed inside `euphoria-sveltekit`. No original PHP files, main-site files, production data, signing keys, DNS, or release systems were changed. There were no commits, pushes, production deployments, cutovers or destructive database commands.
