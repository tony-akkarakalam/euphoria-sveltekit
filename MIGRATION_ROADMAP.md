# EUPHORIA migration roadmap

## Phase 2 implementation order

| Phase | Delivered locally | Acceptance evidence |
| --- | --- | --- |
| 2A | Original practice UI and Canvas renderer, controls, shared fixed-step model and replay primitives. | PHP final replay fixtures, legacy JavaScript state fixtures and matched Chrome practice/controls. |
| 2B | PostgreSQL identity, recovery, session rotation and browser Recovery Record. | Local API registration/recovery assertions, PHP bcrypt compatibility and browser journey. |
| 2C | Server-issued ranked runs, deterministic replay, atomic score storage and board. | Invalid and concurrent submission checks, indexed board and end-to-end ranked result. |
| 2D | Validating importer, source rehearsal, exact ordering, safe repeat and backup restore. | Isolated snapshot and synthetic tie results in the data migration plan. |
| 2E | Integrated teaser/game/relay, font stability, dependency remediation and measured release checks. | Phase 2 report lists executed tests and remaining physical-device and hosting checks. |

The production cutover is a separate approval gate. It requires the authoritative snapshot, staged HTTPS and proxy verification, a legacy issuance drain, reconciliation and a staffed rollback window. [Phase 2 report](./PHASE_2_REPORT.md) · [Deployment and cutover](./DEPLOYMENT.md)

## Original planning milestones

Phase 0 is the audit and planning phase. Implementation starts only after approval. This order protects the cinematic reference and rehearses identity compatibility before any production cutover.

| Phase | Work and dependencies | Exit evidence |
| --- | --- | --- |
| **0. Source audit** | Inventory current checkout, generated export and historical evidence. Trace visitor experience, deterministic model, identity, persistence and deployment. Identify unknowns and prepare this plan. | Five reviewed Markdown documents, verified findings distinguished from assumptions, and a numbered parity checklist. |
| **1. Baseline and platform** | After approval, freeze the approved page/media/reference-capture set. Confirm production routing, stable origin and database option. Scaffold SvelteKit/TypeScript and staged Node/PostgreSQL only then. Establish screenshot, accessibility, network delay, replay and smoke harnesses. Use isolated synthetic records. | Reproducible reference runs, approved visual comparison matrix, secure local/staging skeleton and performance measurement protocol. Public hosting arrangement verified or a deployment blocker documented. |
| **2. Teaser, intro and landing** | Port layout and tokens, fonts, safe areas, logo/RAJAGIRI, gate, gesture-controlled media, shared cinematic storyboard, fallback and cleanup. Port countdown, lighting, cursor and direct game link. Depends on Phase 1 reference and routing. | Checklist 01–22. Matched cue times and sampled geometry, delayed-module/media tests, reduced-motion and failed-capability paths, keyboard/portrait/landscape parity. |
| **3. Doomsday** | Port dialog, state normalization, broadcast, receiver bands and timed scan, diagnostics, terminal, voluntary revelation and reveal motion. Depends on landing launcher, shared dialog/cursor and motion infrastructure. | Checklist 23–34. Fresh, partial and restored progression match, including stored diagnostics, short keyboard viewport and access/focus behavior. |
| **4. Last Signal practice and model** | Port model 1 with source fixtures first, then independent Canvas 2D art, lobby/brief, input controls, practice best, and flight lifecycle. Implement the composite of practice and ranked entry points with staged tests. Depends on Phase 1 routing/test harness. Can progress alongside Phase 3 after shared design tokens are settled. | Checklist 35–46, 48–61 as applicable. Same original fixed-seed results and intermediate states, both modes, touch/keyboard controls and naturally ended flights. Ranked-specific assertions remain open until Phase 5. |
| **5. Ranked backend and identity** | Add PostgreSQL schema and auth services, JSON route parity, legacy validation/hash support, ranking/history, server replay, limits and failure behavior. Integrate one-time Recovery Record and ranked launch/results. Schema and synthetic recovery fixtures can be built after Phase 1, but ranked release requires Phase 4's proven model. | Checklist 47 and 62–72, 75. Synthetic PHP-to-Node recovery, same-URL cookies, UTC and tie proof, timeout/error paths, independently replayed score and atomic duplicate handling under concurrency. |
| **6. Data rehearsal and production parity** | Rehearse snapshot import, recovery/session continuity, drain or bridge, backup and rollback against isolated staging. Run controlled cold/warm and constrained network profiling, pixel/cue comparisons, real device and accessible interaction passes. Tune purely internal costs if needed, with repeat parity checks. Depends on Phases 2–5. | Checklist 73–74, 76–84 on staging. Exact imported board and recent records, documented origin/proxy and CSP verification, approved performance and test evidence, and a proven rollback procedure. |
| **7. Authorized cutover** | Confirm an approved migration window. Drain old ranked runs or apply the time-limited compatibility plan, freeze writes, import and reconcile private data, switch the original origin/base, run acceptance smoke tests and open the single database writer. Keep protected rollback artifacts and monitor results. | Existing players recover with original records, retained cookies work where supported, top ten and own rank reconcile, and practice survives API issues. No duplication during the switchover. Confirm monitoring and next backup/restore check ownership. |

## Decisions to close before production migration

- **Hosting and routes.** Can the college serve the Node application over HTTPS or reverse-proxy the original public path to it? Confirm `last-signal.html`, the legacy API mapping, TLS termination, cache rules, forwarding and media ranges on staging.
- **Data authority.** Which deployed store is authoritative, and who owns access, maintenance window, snapshot verification and recovery/rollback? Verify counts, hash algorithm mix and existing session reachability privately.
- **Ranked operations.** Approve the planned 30-minute drain or a short legacy token bridge. Agree how existing users with no usable cookie or Recovery Record are supported, and what organizer process governs prizes when replay-valid automated play cannot be distinguished from a human pilot.
- **Device and performance acceptance.** Assign availability for physical iOS/Android, smartboard, a native screen-reader session and the actual hosted origin. Set thresholds from matched baseline traces for gate readiness, first frame, CLS, INP, dropped frames and API p95/p99 while preserving the film and storyboard.

## Verification and release gates

| Gate | Required proof |
| --- | --- |
| Visual and interaction | Same page/section order, copy, assets, timing, keyboard/modal behavior and mobile geometry across the parity matrix. Use the latest watermark release and the restored storyboard as time-sampled reference material. |
| Model and ranks | Deterministic TypeScript parity against legacy JavaScript and PHP, private replay validation, accepted result durability and transactional once-only scoring. Full tie/ordering reconciliation for every imported best and recent list. |
| Identity | Original credential downloads verify against migrated hashes without requiring a fresh registration. Same-origin session continuity or an explicitly approved recovery plan. No exposed tokens, recovery material, keys or private rows in site exports or telemetry. |
| Operational | Actual HTTPS hosting, private PostgreSQL, protected backups, measured request ceilings, no-store rank/profile responses, safe rollout, and a restore proven on staging. |
| Performance | Separate gate-ready, media wait, film running time and cinematic duration. Improve startup, traffic and contention while retaining the verified visual/interaction baseline. Repeat comparative measurements after optimization. |

[Audit](./MIGRATION_AUDIT.md) · [Proposed architecture](./ARCHITECTURE.md) · [Parity checks](./FEATURE_PARITY_CHECKLIST.md) · [Data migration and cutover](./DATA_MIGRATION_PLAN.md)
