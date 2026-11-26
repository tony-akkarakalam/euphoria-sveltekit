# EUPHORIA development and deployment

## Azure App Service Linux

Use App Service Linux with Node.js 24 LTS and Azure Database for PostgreSQL Flexible Server in the same Azure region. The audit verified Node 24.22.3 and npm 11.19.1 on Windows and Ubuntu WSL. Confirm Node 24 and the intended PostgreSQL major are available in the college's subscription and region. PostgreSQL 17 is the workflow target. The local database audit ran against PostgreSQL 18.7. Put the application on a dedicated hostname at `/` where possible. Build separately with `EUPHORIA_BASE=/euphoria` for a subpath deployment and forward it exactly once. [App Service Node configuration](https://learn.microsoft.com/en-us/azure/app-service/configure-language-nodejs) · [Flexible Server network and TLS](https://learn.microsoft.com/en-us/azure/postgresql/security/security-overview)

1. Provision an isolated staging slot or app, App Service VNet integration and PostgreSQL private connectivity with DNS resolution. Create an empty app database with separate operator and runtime roles, store secrets in access-controlled App Settings or Key Vault references, and configure HTTPS Only. Keep staging data and keys separate from production. [Environment settings](AZURE_ENVIRONMENT_VARIABLES.md) · [Staging checklist](AZURE_STAGING_CHECKLIST.md)
2. On Linux, run `npm ci`, `npm run check` and `npm run build`. The validation workflow produces `euphoria-azure-root.zip` from the root build with `build/`, `package.json`, `package-lock.json` and Linux `npm ci --omit=dev` dependencies at its top level. Package a separate artifact after prefixed validation when using `/euphoria`. Set `SCM_DO_BUILD_DURING_DEPLOYMENT=false` when using a prebuilt artifact. Keep the source-based migration tooling and snapshots outside the deployed ZIP. [Azure ZIP deployment](https://learn.microsoft.com/en-us/azure/app-service/deploy-zip)
3. From a trusted operator environment with private database access, run `npm run db:migrate -- --apply` using the migration role's hostname-verified connection. Use the runtime grants below and verify them with the runtime identity in staging. The runtime should have no DDL, schema CREATE, extension, superuser, or database creation privileges. Assign schema changes, backup and restore separately.
4. Set startup to `node build` from the ZIP root, `NODE_ENV=production`, `HOST=0.0.0.0`, and let Azure inject `PORT`. Set `ORIGIN` and `EUPHORIA_ORIGIN` to the same public HTTPS origin. Configure the slot's Azure Health Check to GET `/api/health` (or `/euphoria/api/health`). Confirm 200 over the platform's probe hostname and route without canonical redirects. Check `/api/ready` separately after schema setup, deploy and swap. Stay on staging until the asset, relay, security, load and restore checks are signed off. [App Service settings and PORT](https://learn.microsoft.com/en-us/azure/app-service/reference-app-settings) · [Health Check](https://learn.microsoft.com/en-us/azure/app-service/monitor-instances-health-check)

The GitHub workflow is validation only. The college team must add and review it in their repository, establish protected branches and approval, and publish the validated artifact to staging through their authorized release process. Any future deploy workflow should use a protected environment and workload identity federation scoped to the intended app or slot.

### Runtime database grants

Use a role with database `CONNECT`, schema `USAGE` and the following object permissions. Keep DDL, historical import and expiry cleanup with separate operator roles. The listed grants passed readiness, registration, recovery and concurrent ranked submission on local PostgreSQL 18.7. Verify the same flows in staging with the runtime identity.

| Relation | Runtime operations |
| --- | --- |
| `players`, `relay_limits`, `ranked_runs`, `pilot_best` | `SELECT`, `INSERT`, `UPDATE` |
| `pilot_sessions` | `SELECT`, `INSERT`, `DELETE` |
| `flight_records` | `SELECT`, `INSERT` |
| `relay_schema_migrations` | `SELECT` |
| `relay_imports` | Operator only |

## Development

Use the Node version declared in `package.json`, npm and a separate development PostgreSQL database. Export the environment settings into the shell before starting development or building. For the built Node process, you can also use `node --env-file=.env build`. Never put a real `.env`, database dump, private manifest, or old signing key in `static/` or the release artifact.

1. Install the locked packages with `npm ci`.
2. Create a dedicated local PostgreSQL database and set `DATABASE_URL` to it. Copy `.env.example` for the rest of the environment. For HTTP development set `EUPHORIA_ALLOW_LOCAL=1` and keep Node bound to loopback.
3. Generate **two** independent random hex keys with `node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"`, once per key. Save them in protected environment configuration. The rate key is required for registration and recovery. The ranked key and `EUPHORIA_RANKED=1` enable new run issuance.
4. `npm run db:migrate -- --apply` applies the ordered migrations using the exported `DATABASE_URL`. A separate migration credential can be set in the operator shell. The public teaser and practice do not need that connection.
5. Run `npm run dev`, or `npm run check`, `npm run build`, and `npm run start`. The legacy game bookmark is `/last-signal.html` relative to the configured base. Run `npm run test:model` for the replay tests and `npm run test:teaser` for the Phase 1 regressions. `npm run test:game` uses the production build. `npm run test:relay` runs against an explicitly marked loopback test database with `EUPHORIA_TEST_DATABASE=1` and a current schema.

## Environment

| Name | Use |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection from Node. Remote connections require `sslmode=verify-full`. Keep credentials in the secret manager. Assign separate database roles for schema migration, runtime, backup and restore. |
| `EUPHORIA_DB_POOL_MAX` | Per Node process pool size, default 8, allowed 1–20. Budget peak processes across all slots and leave headroom for operators and other clients. |
| `EUPHORIA_RUN_KEY` | Domain-separated HMAC key for new ranked tokens. Exactly 64 lowercase hex characters. Keep stable between process replicas and while issued tokens remain valid. |
| `EUPHORIA_RATE_KEY` | Independent 64-character lowercase hex HMAC key for stored rate buckets. Never reuse the ranked key or legacy key. |
| `EUPHORIA_RANKED` | `1` starts issuing new ranked runs. Leave disabled before acceptance, during a drain or whenever the scored service must pause new runs. Already-issued valid new runs can still submit during a drain. |
| `ORIGIN`, `EUPHORIA_ORIGIN` | Set both to the same explicit public HTTPS origin in staging and production. Use a scheme, host and optional port with no path. `ORIGIN` informs adapter-node; the relay independently verifies Origins against `EUPHORIA_ORIGIN`. |
| `EUPHORIA_ALLOW_LOCAL` | Explicit HTTP loopback development switch. Requires a loopback host and peer IP. Keep `0` in production. |
| `EUPHORIA_BASE` | Optional build-time URL prefix. It determines routes, assets and the host-only session-cookie path. |
| `HOST`, `PORT`, `ADDRESS_HEADER`, `XFF_DEPTH` | Bind to `0.0.0.0` on App Service and use its `PORT`. Bind to loopback for local testing. Configure address forwarding only when trusted ingress verifies the client address and blocks bypass. |
| `EUPHORIA_TEST_DATABASE` | Explicit `1` gate for integration tests that write test rows. Use a dedicated loopback-only database. |

## Deployment and operating checks

Build on the target Node version. Start the generated adapter-node output behind HTTPS and set the original host and base path. Proxy `/last-signal.html`, teaser assets and both relay entry points to this same Node writer. Route `/api/index.php?action=…` explicitly ahead of any generic PHP matcher. The compatibility URL is a SvelteKit route, and both URL forms share quotas and transactions. Cache only content-versioned bundles and safe static assets. Do not share-cache the relay or personalized responses. Verify nonce CSP, font policy, legitimate asset range requests, direct bookmarks, HTTPS redirects and Secure cookie scope as a staging user. Only the proxy should be public. [Adapter-node deployment settings](https://svelte.dev/docs/kit/adapter-node)

### Public asset paths

SvelteKit serves files in `static` from the application's public base. In Svelte and TypeScript, pass the file path within that directory to `asset()`, for example `asset('assets/images/logo-main-reference.png')`. In CSS, use `url('/assets/images/logo-main-reference.png')` so Vite resolves the public asset during the build. The emblem renders from `/assets/images/logo-main-reference.png` at the root and `/euphoria/assets/images/logo-main-reference.png` when built with `EUPHORIA_BASE=/euphoria`. Forward the configured prefix once on the proxy. The preload and emblem image use the same anonymous request mode as the CSS mask, which lets Chrome reuse the image response. [SvelteKit asset paths](https://svelte.dev/docs/kit/$app-paths) · [Vite public assets](https://vite.dev/guide/assets#the-public-directory)

After each build, run `npm run test:assets` with the same `EUPHORIA_BASE`. The test verifies the bytes and content types of the shipped images, fonts and video files, then checks the intro, landing, Doomsday revelation and Last Signal in desktop and mobile Chromium.

### Shared records in local development

The banner “Shared records are offline. Practice is available.” is expected without relay configuration. An unconfigured origin rejects the request first. With loopback policy enabled, a missing, unreachable or unmigrated PostgreSQL database still leaves shared records offline. For a local relay, leave `ORIGIN` and `EUPHORIA_ORIGIN` unset, use a loopback bind, set `EUPHORIA_ALLOW_LOCAL=1`, export `DATABASE_URL` for a dedicated local database, and apply the migrations. `/api/ready` then confirms connectivity and the required schema marker. `/api/last-signal/leaderboard` should return 200. Registration and recovery additionally need `EUPHORIA_RATE_KEY`. New ranked runs require the independent `EUPHORIA_RUN_KEY` and `EUPHORIA_RANKED=1`.

Set ingress connection and request limits, including anonymous leaderboard reads. The application also bounds JSON bytes/read time, active API requests, pool connections, SQL waits, recovery work and concurrent ranked processing per replica. Collect a sanitized outcome count and latency per route. Keep credentials, cookies, authorization claims, replay traces, private IDs and DB row contents out of proxy and error logs. Use a scheduled restricted maintenance job for expired session/bucket rows and expired runs with no flight record. Accepted runs and records remain available for reconciliation. Verify PostgreSQL index use and retention against expected festival traffic on staging.

## Backup and restore

Use encrypted PostgreSQL backups with retention appropriate to the event. Keep protected legacy snapshots and keys in separate custody. Use `pg_dump -Fc` for an on-demand database archive or the provider’s tested point-in-time restore workflow. Rehearse `pg_restore --exit-on-error --no-owner` into a **new isolated database**, using the correct schema role. Check migrations, pilot/session counts, sample recovery, full score ordering, assigned own rank and recent flights before exposing a restored instance. Measure restoration time and keep the downtime owner and verification records with the backup. Do not overwrite a live database during rehearsal. [PostgreSQL backup and restore](https://www.postgresql.org/docs/current/backup-dump.html)

## Cutover and rollback

- Confirm the authoritative protected snapshot, host/base path, scheme, cookie path, staging tests, backup restore, metrics and rollback owner. No local rehearsal establishes production authority.
- Freeze new legacy issuance. Wait for existing flights to submit or expire over the 30-minute window. Keep the legacy key under existing custody. Freeze old writes, capture the final consistent snapshot and check all import issues before applying it to an empty gated target. Set `--include-sessions` only when the same secure origin and path will still receive the cookies.
- Reconcile the protected SHA-256 fingerprint, total pilots, preserved hashes, recent and best rows, board tie order, session count and eligibility. Exercise legacy Recovery Records and a synthetic score. Point teaser, game and relay routes to Node together. Open ranked issuance only after that verification. There must be a single scoring writer.
- Before new writes, rollback can restore routing to the frozen old service. After new writes, freeze both systems and snapshot the new database first. Reconcile new pilots, scrypt hashes, sessions and scores before any older writer is enabled. Prefer a forward fix if the legacy PHP verifier cannot read the new hashes. Never restore a stale board over active new results. Retire the legacy signing key only after drain, reconciliation and explicit operational approval.
