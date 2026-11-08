# Customer release hardening — source candidate v1

Status: SOURCE_AND_MOCKED_TESTS_ONLY. No build, function, deployment, account
configuration or publication is established by these source changes.

The later default-off platform/package candidate is described in
CUSTOMER_VERCEL_WIRING.md. It supersedes the earlier absence of a platform shim
below, but does not establish hosted transport custody or activate any route.

## Unchanged platform

The active vercel.json, existing build-production.mjs, unified twelve-app build,
service map, publication policy and API 503 denials remain unchanged. No file is
added under api/, .vercel/output or another function-discovery directory.

The earlier B3 result measured the ordinary QS build with a customer flag:
17,728,467 bytes in the main JS artifact. Its raw public directory included
maintenance/download/email files and Brown Federal pages. This is not evidence
that those files were served publicly: the existing unified assembler filters
output and current Vercel routes deny reserved download/maintenance paths.

## Separate frontend source

The customer HTML uses customer-main.tsx, CustomerReleaseRoot, the existing
CustomerWorkspace and HostedEmailAccount, plus a small system-font stylesheet.
It does not import legacy App, i18n startup, analytics/demo interception, broad
navigation or sibling apps. Invalid production-mode/direct-Clerk/key-shape/
canonical-origin configuration shows an unavailable page, never local identity.
Key shape is not proof of an authentic instance. No real configuration is
selected here. No development-build sign-in is needed for this source stage.

vite.customer.config.ts is not selected by the ordinary Vite/Vercel command.
It uses one HTML entry, no public-directory copy, no external font references,
no source maps and private staging. Vite emits a plain build-manifest.json
filename inside staging; after a successful bundler return, the build helper
moves that manifest outside staging before renaming staging to the assembler's
intermediate public directory. It does not use the legacy Vite plugins/configuration.
The first separately approved private attempt failed because Vite/Rollup
rejected ../build-manifest.json. Its evidence and unmeasured budget state are
retained. The staging correction and one fresh isolated retry were approved
separately, without authorizing any deployment.

The explicitly invoked scripts/vercel/build-customer-release.mjs command is
default-off. Without --build it emits plan metadata only. Its execution path
requires GP_QS_CUSTOMER_RELEASE_BUILD=1 plus the existing explicit production
selector inputs, Node 22 and fresh separate outputs. Only mapped QS frontend
settings and a small process environment allowlist reach one fixed build child;
backend credentials, preloads and inherited VITE settings are not forwarded.
No installs, SDK/native preparation, Mac safety suite, database, browser,
listener or publication command is part of that path.

This is environment scoping, not full sandbox isolation. Future execution
needs its own cleared environment, safe dependency/cache custody, blocked
networking where appropriate, resource bounds and separate approval. The
source stage never executes this child, Vite or a production assembler input.

## Strict artifact contract

customer-publication-policy.json is matched exactly against an immutable policy.
The separate assembler accepts only the single customer document and manifest-
referenced browser assets. No branding file is currently approved/needed.
Unknown files, extra application entries, external/inline HTML scripts, missing
references, links/traversal, hard-linked input files, maps and credential-shaped
content are refused. Credential patterns are heuristic, not proof of absence.

The initial-JS budget is 1,048,576 uncompressed bytes over the manifest's static
dependency closure plus HTML preloads and their static closures. Dynamic imports
not preloaded are excluded from this metric but remain inventoried. Remote
Clerk UI transfers, API latency, CSS/runtime performance and real user loading
experience are not measured. Synthetic positive/rejection cases do not establish
that a new real build meets this ceiling.

The intermediate container is artifacts/guardian-qs/dist/customer-release.
The final, separate container is dist/customer-release-site. Its public/
contains the renamed root index.html and referenced assets; inventory.json
stays outside public/. The intermediate build-manifest.json also stays private.
A partial final copy retains INCOMPLETE qualification and is not repaired/reused.
An interrupted staging handoff does not expose a completed public input, and
its retained manifest/staging state prevents automatic recovery or reuse.
Neither B3 output nor unified output nor the working preview is overwritten.
The current global deployment does not select this output.

## Dormant Node ingress contract

customer-ingress.mjs is a pure, injected Node-stream-to-Fetch adapter. Merely
importing it does not load a provider/driver, read environment, start a listener,
create a pool or select configuration. Its default is a 503 denial.

Enabled construction requires a canonical configured origin, a customer handler
and a verifyTransport function from a separately qualified platform shim.
Forwarded headers cannot create this qualification; no hosted shim is supplied.
Host/raw-header consistency, known routes/methods, ambiguous framing, unsafe
origins, unsupported pre-parsed bodies, raw UTF-8 and 4096-byte limits are checked.
The bridge forwards only authorization/content-type/origin/sec-fetch-site to a
configured-origin Request. Cookies and request-derived forwarding authority are
not passed to the composition. Duplicate request headers are refused, including
benign ones; compatibility with actual Vercel raw headers remains unestablished.

The bounded deadline is at most six seconds. The JSON response bound is
512 KiB; responses with cookies, redirects, unsupported status/type or malformed
JSON are refused. Generic no-store responses do not disclose raw errors.
The adapter closes keepalive rather than silently reusing a rejected body stream.
Real socket/platform lifecycle behavior still needs separately approved tests.

Abort/timeout handling limits waiting and suppresses late response writes; it
does NOT promise underlying Clerk/SQL cancellation or rollback. A dispatched
operation may finish after a timeout. Such responses include outcome:
unconfirmed and never claim a successful save or no effect. The application
must not automatically retry writes. Exactly-once/idempotent create semantics
are not established by this source.

customer-function-packaging.plan.json is documentary, not Vercel configuration.
Raw stream custody, host/TLS trust, bundling/cold-warm behavior, real production
Clerk, PostgreSQL TLS/roles and activation approval are still missing. Do not
wire the existing broad API index into this profile as a shortcut.

## Verification and authority

Only isolated mocked Node/React tests are authorized for this stage. Build
launches are injected spies; artifact records are synthetic fixtures; request/
response streams are in-process mocks; authentication and SQL remain mocked.
No HTTP service is started. No B1 compiler, B2 database or B3 build is replayed.
Earlier evidence retains its exact inputs and limits, not qualification of the
new profile or hosted adapter.

New untracked files receive separate fingerprints. The tracked-eligible source
inventory cannot claim them until tracking/publication preparation is approved.
No staging, commit, push, PR change, merge, deployment, authentic credentials,
domain/DNS change, account grant or Governor/native/codec/proof activation is
included. Full platform hosting and customer-only initial release remain
separate deployment choices, neither selected globally here.
