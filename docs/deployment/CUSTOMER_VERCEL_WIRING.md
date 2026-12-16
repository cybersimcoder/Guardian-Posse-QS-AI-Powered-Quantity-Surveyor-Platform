# Customer Vercel wiring — inactive source candidate

This adds source and mocked tests only. The active multi-app vercel.json,
deployment-profile.json, both retained profile references and all active API 503
denials are unchanged. No api/ or .vercel/output directory is emitted by import
or by these tests. No credentials, account grants, providers, SQL, domains,
environment settings, publication, merge or production activation are included.
The customer workspace remains a limited project-metadata release, not proof
that the full multi-app platform is production-qualified.

## Candidate flow

Separately invoked buildCustomerDeployment(environment, { root }) validates
the existing dedicated production frontend selector against the backend
configuration, builds the dedicated frontend using the existing helper,
checks the assembled static receipt and file hashes, then bundles only the
customer function entry and its dependency graph. This is a callable build
helper, not an active Vercel build command or new CLI deployment command.

GP_CUSTOMER_DEPLOYMENT_BUILD=1 and GP_QS_CUSTOMER_RELEASE_BUILD=1 are both
required. Existing production frontend/backend contracts must be valid and
agree on one canonical origin, issuer and publishable key. VERCEL=1,
VERCEL_ENV=production and the explicit GP_CUSTOMER_VERCEL_TRANSPORT marker
vercel-node-raw-v1 are also required. These names describe source gates; this
document is not permission to set them or to use authentic inputs in tests.
Preview and local modes fail closed. There is no development-key fallback.

The private candidate is dist/customer-vercel-output/output, in Build Output
API v3 shape, with:

- static/: only files in the existing strict frontend assembler's receipt,
  each reread as an ordinary unlinked file and checked against its digest.
- functions/api/customer.func/: one bundled index.cjs and .vc-config.json.
- config.json: the customer function prefix ahead of the existing customer
  profile routes, preserving all other API/private-path/static denials.

qualification.json stays outside output/. It begins INCOMPLETE, is completed
only after every write, records hashes and never claims production readiness.
Partial outputs are retained and refused on reuse; no automatic cleanup/retry.
Nothing is copied into the active build output or published.

The Node22 function uses launcherType Nodejs, shouldAddHelpers false,
shouldAddSourcemapSupport false and maxDuration 10 seconds. The existing ingress
deadline remains six seconds. esbuild options have no environment substitution,
maps, installs, plugins or broad API entry. It emits one CJS bundle exposing
the ESM entry's default handler and its three named configuration/factory helpers.
Vercel's request entry is the default handler, not those helper exports. esbuild CJS
output metadata has an empty exports list; it does not enumerate the wrapper's
runtime properties. Metadata checks therefore bind the fixed entry/output
identity and CJS shape, not runtime export availability. A separate private
empty-configuration load/disabled-response smoke check must establish that.
Source closure excludes other workspace files; dependencies
must be bundled apart from Node built-ins and the absent optional pg-native
module. The runtime explicitly uses pg.Pool, not pg.native. Real bundling and
optional-module behavior still need a separately approved packaging check.

## Platform and identity boundary

customer-vercel.mjs is outside automatic discovery. Import constructs a lazy
default-off handler; it does not read process environment, import Clerk/pg,
open a socket, start a service or initialize a pool. At request time, missing
or inconsistent configuration gives the disabled 503 without inspecting the
request. Selected scoped configuration is frozen for an instance; changes to
frontend/backend scoped inputs fail closed and require a fresh instance.

Enabled dispatch requires a Node IncomingMessage, unparsed raw stream,
consistent canonical host and matching raw/normalized HTTPS and forwarded-host
headers. The existing ingress still validates route/method, duplicate headers,
framing, origin, byte limits and response shape. Only its small header allowlist
reaches the Fetch composition. Cookies do not become identity; existing Clerk
session verification, operator-provisioned principal, product entitlement and
owner-scoped SQL checks remain intact. Mock injection never grants real access.

The transport marker is an administrator attestation prerequisite, **not**
cryptographic platform/TLS verification. Environment flags and request headers
cannot prove raw-stream custody or that a different host deployment is safe.
Before setting the marker, qualify the actual Node launcher: helpers disabled,
original path/query retained through function routing, raw IncomingMessage and
raw/normalized headers, canonical domain/TLS termination, no alternate untrusted
entrypoint and proxy/header behavior. Missing or incompatible headers refuse
rather than silently widening trust. Synthetic streams are not this evidence.

Timeout/abort prevents late responses, not necessarily Clerk/SQL completion.
Dispatched writes may commit after a timeout; outcome remains unconfirmed.
No automatic write retry, exactly-once or provider cancellation is promised.
No new provisioning, payment, migration, admin or account-change route exists.

## Remaining release gates

Mocked source tests do not qualify a real bundle, cold/warm Vercel lifecycle,
routing or rendering. Those need a separate build and deployment approval.
The source qualification workflow now names the mocked adapter/package suites;
editing it here does not run GitHub Actions or publish the worktree changes.
Production Clerk instance/domain/OAuth, effective environment scope, PostgreSQL
schema/TLS/least-privilege role/backups, explicit principal provisioning and
intended entitlement policy must each be checked under their own authority.
No missing prerequisite can be replaced by a successful static deployment.

The current Vercel connection could not read the team/project. Restore that
access through secure Integrations settings before claiming effective host
configuration is verified. Do not paste keys in chat. Keep guardianposse.ai
assigned unless an independently justified domain change is approved.

References used for this candidate (not evidence of deployed configuration):
- https://vercel.com/docs/build-output-api/primitives — Nodejs launcher,
  .func containment, handler and shouldAddHelpers configuration.
- https://vercel.com/docs/headers/request-headers — host, forwarded host/protocol.
- https://vercel.com/docs/functions/runtimes/node-js/advanced-node-configuration
  — runtime helpers and their disabling contract.
