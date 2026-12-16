# Dormant hosted Governor API slice

Status: source implementation and isolated verification candidate. This is not
deployment, real sign-in, PostgreSQL, HSM, device, native-worker or production
acceptance. `vercel.json` still contains twelve frontends and NO API service.
The staged frontend topology still returns 503 for reserved API requests.

## Scope and preserved behavior

- `hosted/vercel.ts` exports a default-off request handler, not a listener.
- `hosted/governor-app.ts` composes the existing Governor router directly.
  It never imports legacy `app.ts`, `index.ts`, the root router or `auth.ts`.
- `/api/auth/clerk-exchange` retains the existing verified Clerk subject,
  email resolver, platform-token issuer, 401/403/429/503 mappings and Retry-After.
  Legacy auth registers the same extracted handler; OTP, signup, mail and billing
  behavior is not changed.
- `/api/guardian-governor/*` retains its existing token/project guards,
  policy/proposal/approval/lease bindings, transaction code and receipt code.
- Only existing GET/POST operations are mounted. There is no `/api-server/api`
  alias, project-selector API, arbitrary SDK endpoint, socket endpoint, installer,
  native worker, recovery scheduler, proof execution or additional codec action.
  A method/path allowlist precedes the router: adding a shared Governor route
  later does not automatically expose it in this profile.
- Existing bounded adapters remain the public NC2 probe, SHA-256 and echo.
  This does not change NC2, codebook/CRTA contracts, HSM authority or native permits.

## Source dependency gate

Read-only parser inspection from the existing Governor router, cloud-session
helper and Clerk identity helper reached 88 local/workspace source modules.
No workspace imports were unresolved. Named initialization calls and singleton
construction were inspected separately: database pool construction is lazy;
Drizzle schema construction is metadata; the runtime singleton has no provision
call; codec fingerprint initialization reads the source file; the embedded
codec allocates a random in-memory node identifier. SDK exports include field
server/native credential helpers, but this composition never invokes them.

This is static source review, NOT a dynamic no-effects proof. Third-party
packages remain existing lockfile-pinned dependencies. The import graph does
not call SQL, launch workers, provision state or start housekeeping in the
reviewed source. A later change to that graph invalidates this qualification.
The exact graph and source hashes belong in private verification evidence.
The post-implementation graph includes the three new production modules.
Build metadata retains an external dynamic KMS import from the existing audit
authority implementation. This profile rejects non-local authority selection;
it neither invokes KMS nor claims to remove that shared implementation.

## Default-off configuration

Configuration must be supplied server-side through approved secret/configuration
custody. Never send values in chat, fixture evidence or logs.

- `GP_HOSTED_GOVERNOR_ENABLED` must be exactly `1`; absent/`0` returns 503
  without loading the application. Ambiguous values fail closed.
- Node major 22 is the qualified runtime, not the dashboard's previously shown 26.
- `GP_HOSTED_GOVERNOR_ORIGINS` is a JSON array of 1–16 unique, canonical HTTPS
  origins. Paths, credentials, wildcards, localhost and IPv4 literals are denied.
  This is an explicit profile origin policy, not trust of all Vercel tenants.
- Required presence: `SESSION_SECRET`, `CLERK_SECRET_KEY`,
  `CLERK_PUBLISHABLE_KEY`, `DATABASE_URL`, `AUDIT_SIGNING_KEY`.
- Only absent/`cloud` authentication mode is supported. Local-operator and
  SpiderClaw-local-command selectors are rejected, not converted into cloud trust.
- This bounded profile supports the existing local software audit authority only.
  A selected KMS/other authority is rejected, never silently downgraded.
  If supplied, `AUDIT_HMAC_ALG` must be `sha256`, `sha384` or `sha512`.
- If `AUDIT_REQUIRE_PQC=1`, both existing PQC key records must also be configured.
  Presence is NOT validation of a key, custody, algorithm or deployment.
- Changed origins after initialization require a process restart. Other issuer,
  key, policy and database configuration changes require restart/redeployment
  and renewed acceptance; the legacy token module snapshots its signing secret.
- Failed initialization remains failed in that instance; no automatic retries
  contact providers or broaden the profile.

The configuration selector returns public origins only, never credential values.
It does not prove a database is reachable, an issuer is correctly configured,
or a key is available to an authorized signer. No settings have been populated.

## Request and resource boundaries

Unselected routes return 404, unsupported methods 405, malformed JSON 400 and
oversized JSON 413. JSON remains capped at the existing 2 MiB limit.
Responses are no-store. Helmet/compression remain enabled. Unknown routes,
disallowed origins and invalid bodies do not reach provider middleware.
Only the token exchange invokes Clerk decoration; Governor requests retain the
existing platform-token verification. Unverified header/body identity is not a
substitute.

No forwarded proxy is trusted pending real transport custody evidence.
The general limit is 200/minute and exchange limit 60/minute, keyed on the direct
peer. Request-driven, capacity-bounded stores have no housekeeping timers.
These are **per-instance** controls, not shared/serverless global quotas.
Unqualified proxy behavior may aggregate legitimate clients into one bucket.
Trusted forwarding and a shared limiter need separate design/acceptance before
production exposure. The profile does not retrofit legacy global CORS rules.

The diagnostic shim emits fixed messages only, never passed error objects,
request data, tokens or provider responses. Those messages are not receipts.
Canonical receipts remain the existing SQL transaction path.

## Verification and its limits

The named fixture suites use in-memory HTTP streams without opening sockets,
mock Clerk lookup/minting boundaries and a scripted in-memory store.
The Governor route tests reuse the actual token guard, policy/lease/payload
comparisons, bounded adapter and receipt hash construction with synthetic rows.
The store does NOT implement SQL predicates, transaction rollback, concurrency,
advisory locking, durability or a real receipt export. Fixtures intentionally
select canonical rows rather than claiming to emulate PostgreSQL filtering.
Cross-record database filtering requires separate PostgreSQL acceptance.

Test command (isolated, cleared environment; private output required):

```text
pnpm --filter @workspace/api-server exec vitest run \
  src/routes/clerk-exchange.test.ts \
  src/hosted/governor-app.test.ts src/hosted/vercel.test.ts
node --test scripts/vercel/governor-profile.test.mjs
```

Typecheck and a targeted esbuild bundle may compile this handler with existing
dependencies into a private output directory. Compilation does not activate it.
Do not run the broad legacy API build/start or any database/provider acceptance
under this scope.

## Remaining acceptance / activation gates

1. Review the full narrow graph/build metadata for unexpected imports; retain
   source hashes and the exact tested/build candidate identity.
2. Separately review/adopt the packaged artifact digest for the exact deployment,
   deliver `governor.mjs`, all listed `chunks/*.mjs`, and `codec-binding.json`
   in the fixed packaged layout,
   and validate that layout in the actual serverless runtime. The dormant
   hosted path now rejects absent/mismatched artifacts; it does not fall back
   to the checkout. Compilation is not deployment qualification.
3. Preserve the explicitly selected project-owner-or-current-admin approval
   role. This is not a super-administrator-only policy or a new approval
   authority; stale token admin claims remain insufficient.
4. Approve/provision the complete canonical schema, disposable data, issuer
   configuration, private access, trusted origins/proxy and bounded SQL capacity.
5. Separately accept real browser sign-in, token exchange, project access,
   exact-job approval, denial/replay cases and durable SQL receipt/export linkage.
   Project-selector and sibling-app API dependencies are not yet mounted.
   The legacy Governor can return a completed SQL receipt with
   `veriGateProjection: not_recorded` if its separate audit projection fails.
   A successful bounded adapter is not proof of a complete signed governance
   chain. The hosted-only strict writer described below does not use that
   fallback; its real SQL atomicity and deployment acceptance remain unproven.
6. Decide Vercel project protection, Node 22, public routing, API service wiring,
   shared limits and preview versus production. No configuration is changed here.
7. Obtain separate publication/deployment approval. No commit, push, PR change,
   merge, environment update, provider call, listener, native command, proof,
   migration, service activation or production readiness is authorized by this
   document or by a passing fixture/build result.

## Dormant packaged-codec and strict-evidence repair

This separately approved source/isolated-check slice does not activate an API
service, change the twelve frontend services, update an environment, or authorize
publication. The default remains off. Existing dependency installations only;
no installer, native worker, device command, Isabelle proof or listener is used.

### Packaged artifact identity

`scripts/vercel/build-governor.mjs NEW_PRIVATE_OUTPUT_DIRECTORY` targets Node 22
and the isolated entrypoint only. Its compiler injects the codec source SHA-256
and build-settings digest into the package. It emits a canonical UTF-8,
sorted-key, newline-terminated `gp.hosted-codec-artifact-binding.v2` manifest
containing those identities, the entry's SHA-256 and a sorted, unique `files`
list binding every runtime module by relative `path` and `sha256`. There is no
self-hash: the detached manifest is hashed separately.

Runtime additionally requires an independently selected
`GP_HOSTED_GOVERNOR_ARTIFACT_DIGEST` (the manifest-byte SHA-256). The loader
accepts only the fixed entry `governor.mjs`, manifest `codec-binding.json` and
bounded `chunks/[A-Za-z0-9_-]+.mjs` paths. The runtime list must exactly match
the package (no missing or additional modules), contain at most 32 modules and
total at most 16 MiB; the manifest remains limited to 16 KiB. It
rejects linked paths/nonfiles/oversized inputs, checks exact canonical bytes
(including duplicate-key rejection), compiled source/settings identities and
all listed runtime-module bytes before importing the application. V1 manifests
are rejected, not silently adopted or used as a fallback. A changed origin or
artifact selection requires process restart. Test-signing selectors and
unsupported authorities are rejected. No request can choose a path, pin,
provider, synthetic identity or legacy fallback.

The compiler now uses ESM code splitting. A pure origin-policy module breaks
the prior application-to-entrypoint runtime import cycle. Compiler-metadata
review walks the entry's **static** import closure and rejects non-reviewed
source inputs or external dependencies other than its narrow built-in list.
Lazy chunks are still compiled and inventoried, but never evaluated by that
review. This repairs the single-file build's eager database/Clerk import issue.
It is structural packaging evidence, not an observed serverless cold start.
Application loading still follows enablement, configuration and pin checks.
The verifier itself and the deployed filesystem require trusted, immutable
delivery; self-consistency checks do not create an independent trust root or
guarantee safety against concurrent filesystem replacement.

The pure probe still uses the identical NC2 sample/tool/action/payload contract.
The legacy offline wrapper keeps its original fingerprint and output. Hosted
results additionally bind the exact manifest/source/bundle identity. This is
local software artifact integrity, not an independent release signature,
FIPS/CMVP validation, Full-mode codebook/CRTA qualification or native execution
observation. No production pin is adopted by building a candidate.

### Transactional hosted evidence

Production composition explicitly chooses `createGuardianGovernorRouter(binding)`.
The existing default router remains legacy. Hosted mutations lock the project
before mutation, then the proposal where applicable, then the shared audit
stream. Primary Governor receipts, mutation state and their keyed audit
projections all use the **caller's transaction**. The writer uses read-only
catalog inspection to require the existing valid/ready unique request index
with the exact expression/predicate; it never creates or repairs it. Missing
schema/index custody is a deployment blocker requiring separate database
approval. No shared best-effort helper or global/nested transaction is used.

New signed records bind the exact primary receipt/hash, detail digest, actor,
job/policy identity and artifact. The writer verifies the current primary head
and its keyed projection, the audit head, newly created authentication envelope
and stored readback. Unknown algorithms/keys, unsigned or invalid signatures,
missing required PQC, duplicate/missing/conflicting evidence and old incomplete
records block the operation. Historical authenticated artifact linkage does
not authorize an old proposal under a new artifact. This is not whole-history,
tail-truncation, independent anchor or nonrepudiation verification.

Before a bounded adapter runs, the hosted path requires current policy-document
identity, the proposal's exact signed artifact/job/lease/approval requirement,
and, when required, the authenticated approval receipt referenced by the
canonical approval row. **The approver is that receipt's actor**, not the
executor, an invented approval-table field or a request-supplied identity.
Canonical signed lease expiry is checked against the active approval (or the
original request when approval is not required); SQL-only lease extensions
cannot authorize work. Shared envelope bounds must preserve the exact actor
and approver; an identity that would be silently truncated is blocked.
An authorization/admission receipt is also written and authenticated inside
the transaction before calculation. Old/incomplete receipts are not backfilled.
Use a fresh proposal/approval when artifact identity changes.

The three existing adapters remain the only allowed calculations. Evidence
failure after calculation rolls back transactional database changes but cannot
undo or deny that calculation happened. A hosted execution error returns
`completion: not_confirmed`, `reconciliationRequired: true` and an
`adapterInvoked` observation; it never auto-retries or fabricates committed
success. An ambiguous commit requires operator reconciliation, not automatic
re-execution. The fixture rollback model is not live PostgreSQL durability,
concurrency, lock-order, key-custody or crash-recovery proof. This design is
**not** a durable native-worker prelaunch permit or service-recovery authority.

### Restricted checks and remaining boundaries

Approved checks are the named build/profile source tests, binding/probe/evidence/
Governor fixture tests, API typecheck and one targeted bundle build, in a cleared
application environment with kernel network isolation and private output/cache.
The boundary-repair slice additionally runs those same fixtures with synthetic
inherited CI test selectors. Fixture-only hooks scope and restore every audit
selector they mutate after each test; production rejection remains unchanged.
Negative controls still require production entry/writer rejection of the
inherited selectors. The slice permits at most two targeted build attempts and
does not evaluate emitted entrypoints or chunks.
SQL and provider boundaries are mocked; ephemeral software HMAC fixtures are not
HSM or FIPS evidence. The compiled bundle is not evaluated. Existing unchanged
frontend build results may be reused.

After successful checks, only reviewed repairs and the refreshed unsigned source
inventory may be staged. Commit, push, PR changes, activation, real SQL/provider
acceptance, migrations, native execution and deployment remain separately gated.
