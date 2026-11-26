# Last Signal backend and model

## HTTP surface

All routes are under `/api/last-signal/` relative to the public base. The cached-client compatibility URL `/api/index.php?action=<action>` dispatches to the same SvelteKit handlers. Relay responses are JSON and `Cache-Control: no-store`. SvelteKit can also reject cross-origin form requests before the JSON handler. Writes require an explicit matching Origin and JSON with exactly the documented fields. The read endpoints may omit Origin. `Sec-Fetch-Site` from a sibling or different site is rejected.

| Method and action | Request and success |
| --- | --- |
| GET `leaderboard` | `{ ranking, player }`. Public rows contain rank, pilot display name, points, survival seconds, UTC date and a viewer-relative `you` flag. Personalized `player` is nullable. |
| GET `player-profile` | `{ player }` with private ID, name, rank, nullable best, and up to eight recent results. Only the session holder sees this profile. |
| POST `register` | `{ name }` with 3–20 ASCII letters, digits, `_` or `-`. Returns 201 with `{ player, credential }` and sets a rotated cookie. This is the only response that contains the generated plaintext recovery credential. |
| POST `recover` | `{ id, credential }`. Returns `{ player }` with a rotated cookie. Unknown pilot and wrong credential share the same response. Compatible PHP bcrypt can be upgraded to scrypt after successful proof, keeping the recovery text valid. |
| POST `logout` | `{}`. Deletes the server session digest and the cookie and returns `{ ok: true }`. |
| POST `start-run` | `{}` for an authenticated pilot when ranked issuance is enabled. Returns `{ seed, version, token }`. |
| POST `submit-score` | `{ token, moves }`. Returns 200 with score, seconds, UTC date and `personalBest`. A matching retry returns the original accepted result within the signed run window. |

Failures use `{ error }` with `400` for malformed fields/segments, `401` for failed authentication or recovery, `403` for Origin, signature or ownership errors, `404` for an unknown action, `405` for a method mismatch, `408` for the body deadline, `409` for name conflicts, conflicting/already-consumed submissions without a matching receipt or rules mismatches, `410` for expired/absent runs, `413` for oversized input, `415` for media type, `422` for duration, bounds or terminal-state rejection, `429` for limits and `503` for unavailable resources. Cookie name is `euphoria_last_signal` with 30-day max age, path derived from the deployment base, HttpOnly and SameSite=Strict. Secure is set on an HTTPS deployment. No script can read the session token.

## Model 1 and signed runs

The versioned rule engine runs at 30 integer simulation ticks per second on a logical 720 × 900 field. The seed is an integer in `[1, 2147483646]` and the RNG is `state * 48271 % 2147483647`. Physics, collision and object order remain integer operations. The Canvas renderer interpolates ship and object positions for display. Frame pacing never sets the server result. Joystick angular blending and the keyboard or pad are translated into the same discrete inputs before recording.

A move segment is `[numberOfTicks, direction]`. Zero means neutral, and 1–8 traverse up, up-right, right, down-right, down, down-left, left, up-left. Adjacent equal directions must be run-length encoded. Integers must use integer JSON notation. Limits are 18,000 ticks, a minimum of 90 ticks, 192 KiB request size and a 30-minute signed issuance window. Survival awards floor(ticks × 12 / 30), in addition to energy combos and once-per-object graze points. A trace continuing after a fatal collision is rejected. A deliberate end with hull remaining remains eligible when all other checks pass.

The server signs the exact Base64URL claims with domain-separated HMAC-SHA-256. Claims bind the ledger run, pilot, approved seed, issue and expiry timestamps and model version. The signed ledger and authenticated request must agree. The server checks real elapsed time with the legacy 250 ms tolerance and replays the steering itself. It locks and rechecks the run inside one atomic transaction, then consumes it and writes at most one record. An otherwise valid bound attempt rejected for duration or terminal continuation is consumed, matching the legacy behavior. Cryptographic mismatch and malformed input are rejected earlier. Legal deterministic inputs from automation can still be replay-valid. The protocol establishes an eligible simulation result, with human or prize eligibility handled by the organizer.

Use the same unexpired token and normalized steering segments with a current session for the originating pilot to retry an accepted flight. An accepted run stores a run-specific HMAC of the normalized trace and its original `personalBest` flag in the score transaction. A matching retry returns the stored record and original flag without replay or database writes to scores, even if the board has changed. JSON spacing and property order can differ. An altered trace, a consumed rejection or a pre-upgrade accepted run without a receipt returns 409. Valid requests use the same submission quotas on both URL forms. The browser retries a delivery failure once with the original payload and stops when the page is abandoned or a definitive application error is received.

## PostgreSQL schema

| Relation | Role |
| --- | --- |
| `players` | Legacy-shaped pilot ID, constrained original display name, indexed ASCII-case-insensitive name key, encoded recovery hash. |
| `pilot_sessions` | SHA-256 cookie digest, player and expiry. Registration/recovery rotate the presenting session and cap active sessions at eight. |
| `ranked_runs` | Signed run identity, pilot, seed, issued and expires timestamps, rules version, submission timestamp and nullable accepted receipt fields. |
| `flight_records` | Durable replay result or historical snapshot row. Unique ranked run or legacy import key with immutable metrics, UTC epoch milliseconds and recent-history flag. |
| `pilot_best` | Points to a player-owned flight and stores the indexed ordering tuple. Set in the same transaction as the accepted run. Public ordering is score descending, ticks descending, achieved milliseconds ascending, then ASCII pilot ID ascending. Exact best ties retain the earlier record. |
| `relay_limits` | HMAC action/subject digest, count and expiry. Atomic independent PostgreSQL buckets enforce limits across replicas. |
| `relay_schema_migrations`, `relay_imports` | Applied versions and protected snapshot metadata prevent silent or duplicate imports. |

New recovery records use asynchronous Node scrypt with N=32768, r=8, p=3, random 16-byte salts and a 32-byte derived value. Native verification and the dummy path use timing-safe comparison. Legacy bcrypt verification also performs a scrypt derivation under the same hash budget, and stores that result only after valid proof. This removes the fast low-cost bcrypt failure path. Higher bcrypt costs still have distinct timings. Private legacy bcrypt `$2y$` verification has been checked against a synthetic PHP fixture. Unsupported legacy algorithms stop the importer for review. [Node crypto documentation](https://nodejs.org/api/crypto.html#cryptoscryptpassword-salt-keylen-options-callback) · [Parameterized PostgreSQL queries](https://node-postgres.com/features/queries)
