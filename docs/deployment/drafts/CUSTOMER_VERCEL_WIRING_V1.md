# Customer-only Vercel wiring — draft v1

Status: DOCUMENTARY_CONFIGURATION_DRAFT_NOT_APPLIED.

The companion customer-vercel.v1.json is proposed Vercel configuration, not an
active deployment file. Its filename and directory are intentionally outside
automatic configuration/function discovery. This drafting work has configured
no project to select it and activated no configuration-selection mechanism.
The active root vercel.json remains unchanged. Remote project settings have
not been inspected or asserted by this draft.

No Vercel schema validator, build, local HTTP run, browser, provider call,
account operation or deployment was performed to qualify this draft. It is not
a configuration that has passed provider validation. Referring to a public
schema URL does not fetch or validate against that schema.

## Isolation and future selection

Recommended target: a separate customer Vercel project, with repository root
as its source root and a separately reviewed customer-release branch. That
branch would eventually contain the approved customer configuration as its
root vercel.json; that replacement must not enter the shared multi-app branch.
Creating the branch/project, copying this draft into an active location,
connecting Git, changing a production branch, committing and pushing all need
separate approval. No branch/project name or production domain is selected.

The current root configuration selects the twelve-app build and different
output. A new project alone is not enough to select this draft. Do not assume
dashboard build/output overrides will bypass the checked-in root file, and do
not change the existing project's settings as a shortcut.

Future pushes/project connection may trigger CI and deployments, including
previews in other projects connected to the same repository. Inventory those
triggers and obtain publication approval before connecting or pushing.
The existing twelve-app site, branches, DNS and previews are outside this
draft's change scope. No merge, auto-merge, branch deletion or cleanup of other
PRs is authorized.

## Proposed build and output

| Setting | Proposed selection |
| --- | --- |
| Framework | Other / React + Vite; not Next.js |
| Source root | Repository root |
| Runtime/package pins | Existing Node 22.x and pnpm 10.26.1 in package.json |
| Dependency installation | Existing frozen lockfile; ignore lifecycle scripts and pnpmfile |
| Build | node scripts/vercel/build-customer-release.mjs --build |
| Published directory | dist/customer-release-site/public |
| Private intermediate manifest | artifacts/guardian-qs/dist/customer-release/build-manifest.json |
| Private final inventory | dist/customer-release-site/inventory.json |

Do not select the output's parent directory: it contains private inventory.
The draft invokes only the separate customer entry/profile, not the ordinary
QS entry or twelve-app build. It retains strict artifact assembly and the
1,048,576-byte initial-local-JavaScript limit.

The Node/pnpm pins are inherited from package.json, not invented fields in
the companion Vercel JSON. This draft does not alter package.json, lockfile,
dependencies, native/SDK preparation, current build commands or publication
policy. A fresh Vercel installation remains to be qualified; the local build
reused existing dependencies and did not prove that installation step.

## Required production-only settings — not configured here

| Name | Required role |
| --- | --- |
| GP_QS_CUSTOMER_RELEASE_BUILD | Explicit opt-in, 1 only for the approved build |
| GP_QS_PRODUCTION_HOSTED_ACCOUNT | Explicit hosted-customer opt-in, 1 |
| GP_QS_PRODUCTION_CLERK_PUBLISHABLE_KEY | Production-instance browser setting; value not selected or included |
| GP_QS_PRODUCTION_CLERK_ISSUER | Exact production issuer; not selected |
| GP_QS_PRODUCTION_ORIGIN | One exact canonical HTTPS customer origin; not selected |
| VERCEL_ENV | Platform-provided production context; never manually spoof |

Key shape alone is not proof of a real production instance. The selector
checks that the browser key encodes the issuer hostname. Actual Clerk domain,
instance, allowed-origin and browser configuration still require verification.
No authentic value is requested, read, stored or printed by this draft.

Keep these settings scoped to the future customer project's Production
environment. Do not copy production keys to Preview, retain conflicting
GP_QS_PREVIEW_* settings, or supply inherited VITE_* identity settings that
conflict with the explicit selector. Do not rename/remove existing settings
in the other project. Existing NEXT_PUBLIC_* values do not establish that
this Vite profile is configured.

Backend secrets/database URLs are absent from this JSON and from frontend
settings. Runtime GP_CUSTOMER_* configuration belongs to separately approved
API work; this static draft neither provisions it nor grants access.

## Proposed route ordering and limits

1. Root /api and /api-server namespaces return 503. No customer API function
   is created, imported or routed by this file.
2. Reserved source, metadata, private and maintenance paths return 404 before
   filesystem handling. Listed private filenames are denied at nested paths.
3. Selected encoded separators/traversal forms, backslashes and raw dot
   segments are denied when visible to the routing engine.
4. Filesystem handling may serve only files admitted to the strict customer
   public output. This is not a substitute for the assembler allowlist.
5. Missing assets and remaining dot-file paths return 404 rather than HTML.
6. The root and exact /workspace, /account/email and /sign-in paths map to
   index.html. Existing /index.html is an ordinary allowed output file.
7. All other paths return 404. No sibling app, broad SPA catchall or unknown
   customer route is silently introduced.

Trailing-slash and redirect behavior is not added. Query/path normalization,
URL decoding, filesystem priority, method handling, response headers and
cache policy require provider-side acceptance. Regex text is not proof that
Vercel exposes a particular raw path representation. Denial order is
intentional: a malformed request inside a reserved API namespace may get
503 rather than a later 404; neither result authorizes execution.

Static shell delivery is not authentication or authorization. The frontend
still verifies its configured browser origin; the API must independently
verify sessions, principal binding, current entitlement and ownership.
All methods at the draft's API denial remain unavailable. A future API
exception must be narrowly reviewed ahead of the denial; never replace it
with the broad legacy API server or HTML fallback.

## Evidence retained, not extended

The separately approved synthetic private build produced three browser
files totaling 288,438 bytes. Initial local JS was 286,430 bytes, below the
1 MiB limit. Its first manifest-path failure remains recorded; an explicitly
approved retry passed after the private staging correction.

The separate loopback reference server passed 33 HTTP checks and was stopped.
Those checks used a fixed reference harness, not this Vercel configuration.
They do not qualify these routes, client navigation, real sign-in, production
headers, remote Clerk transfer sizes or the dormant API.

No new checks are claimed for this draft, and prior results are not changed.
Draft additions remain untracked and are not included as newly tracked files
in the existing source inventory. Refresh inventory/fingerprints as part of
a separately approved exact-candidate publication preparation.

## Release gates still open

- Read-only review of this JSON and note, including route precedence,
  negative cases, root/configuration selection and API denial preservation.
- Provider schema/configuration validation and fresh dependency installation
  against a frozen, reviewed source candidate; no current pass is claimed.
- A selected canonical production origin, correct production Clerk instance,
  and verified privacy/access controls for a production-context candidate.
- Vercel checks of actual asset bytes/types, missing assets/private paths,
  exact SPA routes, unknown paths, headers and cache behavior.
- Browser rendering, signed-out behavior and separately approved real sign-in
  and email management; no development sign-in is required by this plan.
- Separate API packaging, raw-body and host/TLS authority qualification,
  production database role/TLS custody and positive/negative ownership tests.
- Complete public-release acceptance, fresh relevant CI, exact commit/tree
  identity, rollback procedure and explicit publication approval.

The production-only profile refuses Preview and mismatched immutable preview
origins by design. Do not disable those checks or fake VERCEL_ENV to get a
green preview. A protected production-context candidate requires separate
approval; even a protected production deployment is not implicitly authorized.
Verify protection and canonical-domain access before any such publication.
If privacy cannot be established, stop rather than expose a half-configured
customer site.

Serving a static shell while all customer API calls return 503 is not a
working customer-product launch. Do not declare the site publicly ready on
the strength of the frontend build or this proposed configuration.

## No authority conferred

This draft authorizes no validation/execution, installation, genuine inputs,
settings/env change, project creation, function activation, account grant,
domain/DNS assignment, service startup, commit/push/merge or publication.
It changes no recorded result and activates no Governor/native/codec/proof
capability. It does not replace the dormant customer function packaging plan.
