# Azure environment and build settings

Treat every slot as a separate environment. App Settings or Key Vault references provide secrets to the server process. Keep secrets out of the ZIP, client code, `PUBLIC_*` variables, workflow outputs and logs. Mark environment-specific secrets, origins and safety settings as slot settings. Use the same stable pair of keys across replicas of one scoring environment. [Azure application settings](https://learn.microsoft.com/en-us/azure/app-service/reference-app-settings) · [Key Vault references](https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references)

## App Service runtime

| Setting | Requirement | Configuration |
| --- | --- | --- |
| `NODE_ENV` | Required for release | `production`. |
| `HOST` | Set on Azure | `0.0.0.0`. For local smoke tests, use `127.0.0.1`. |
| `PORT` | Platform-managed | Inherit Azure's value. Local development may choose an unused port. |
| `ORIGIN`, `EUPHORIA_ORIGIN` | Required for production relay | The same canonical origin, e.g. `https://festival.example.org`. Supply scheme and host, with a port only if necessary, and no URL path. The base is configured at build time. |
| `DATABASE_URL` | Required for readiness and the shared relay | Secret PostgreSQL URI to the DNS hostname and target database. For remote hosts append `?sslmode=verify-full` (or `&sslmode=verify-full` if there are other query settings). URL-encode credentials. Use the restricted app role here and an operator URI for migrations. |
| `EUPHORIA_DB_POOL_MAX` | Optional | Default `8`, accepted integers `1`–`20`. Example budget for three runtime processes and one staging process at `8` each is up to `32` pool clients, plus release clients, maintenance and capacity reserved by PostgreSQL. Include swap/start overlap and replacement instances. |
| `EUPHORIA_RATE_KEY` | Required for recovery, registration and ranked API throttling | Independently provision a 32-byte random secret represented by exactly 64 lowercase hex characters. |
| `EUPHORIA_RUN_KEY` | Required for ranked runs and outstanding submissions | Separate 32-byte random secret with the same encoding. Keep it stable across the 30-minute acceptance window and across versions/replicas involved in a release. Protect the legacy key separately. |
| `EUPHORIA_RANKED` | Release switch | `0` in staging until ready, during new-issuance drains or when ranked issuance is closed. `1` enables new ranked runs. Submission can still accept valid outstanding tokens when issuance is off. |
| `EUPHORIA_ALLOW_LOCAL` | Development only | `1` with loopback host and peer for HTTP testing. Use `0` or omit on Azure. |
| `ADDRESS_HEADER`, `XFF_DEPTH` | Optional, infrastructure-dependent | Leave unset until a trusted proxy sanitizes client address headers and direct access is restricted. For `x-forwarded-for`, set depth to exactly the verified number of trusted hops. The database quotas otherwise see the immediate peer address. |
| `SHUTDOWN_TIMEOUT`, `KEEP_ALIVE_TIMEOUT`, `HEADERS_TIMEOUT` | Optional adapter tuning | Start from adapter defaults, then test timing against App Service's recycle and front-end timeouts. |
| `BODY_SIZE_LIMIT` | Optional adapter edge | Adapter-node defaults to 512 KiB, independently of the relay's 192 KiB limit. Keep both limits effective when installing proxy request limits. |
| `PROTOCOL_HEADER`, `HOST_HEADER`, `PORT_HEADER` | Optional adapter alternatives | Leave unset with explicit `ORIGIN`. Use only on routes behind trusted, validated ingress. |
| `SOCKET_PATH` | Optional adapter alternative | Leave unset for TCP on Azure. |
| `NODE_EXTRA_CA_CERTS` | Optional platform trust | If staging requires extra trusted certificates, point to a managed PEM path available at process startup. Use trusted roots appropriate to the PostgreSQL service. Never set `NODE_TLS_REJECT_UNAUTHORIZED=0`. |
| `SCM_DO_BUILD_DURING_DEPLOYMENT` | Prebuilt ZIP setting | `false`. Deploy the Linux artifact with runtime dependencies already installed. |

[Adapter environment and defaults](https://svelte.dev/docs/kit/adapter-node) · [Flexible Server TLS](https://learn.microsoft.com/en-us/azure/postgresql/security/security-overview)

## Build and verification settings

| Setting | Use |
| --- | --- |
| `EUPHORIA_BASE` | Build-time only. Omit for domain root or set `/euphoria` for a prefixed build. Use the same value when running tests for that build. |
| `EUPHORIA_TEST_DATABASE` | Explicit `1` gate for integration scripts that can write fixture rows. Scripts require a separate loopback database. Omit on Azure. |
| `EUPHORIA_CHROMIUM` | Path to a supported local Chrome or Edge executable. The workflow uses the Ubuntu runner's branded Chrome for video decoding. |
| `EUPHORIA_REFERENCE`, `EUPHORIA_QA`, `EUPHORIA_QA_APP_ONLY` | Teaser fixture directory, optional subset, and reference-free runner mode. Default full local parity uses the read-only sibling export. CI runs with `EUPHORIA_QA_APP_ONLY=1` and exercises current app behavior and stored deterministic fixtures. |
| `EUPHORIA_ASSET_TEST_URL` | Optional local dev-server target for asset tests. Unset to start the compiled server automatically. |
| `EUPHORIA_EVIDENCE`, `EUPHORIA_STABILITY_EVIDENCE`, `EUPHORIA_ASSET_EVIDENCE`, `EUPHORIA_AUDIT_EVIDENCE` | Separate disposable/log folders for test evidence. Create a new location for each audit. |
| `TMP`, `TEMP`, `PW_TEST_SCREENSHOT_NO_FONTS_READY` | Test-harness settings for profiles and screenshots of intentionally pending fonts. Leave production system temporary-directory settings under platform control. |
