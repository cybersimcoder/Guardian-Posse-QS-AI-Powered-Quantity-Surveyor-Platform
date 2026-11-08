# Vercel multi-app preparation — slice A

## Current topology notice

The current root `vercel.json` builds one unified static publication through
`scripts/vercel/build-static-site.mjs --build`, output
`dist/vercel-static/public`. The twelve service-map entries are frontend build
inputs/prefixes, not twelve active Vercel services. Do not apply the historical
per-service dashboard instructions below to the unified deployment.
API routes remain denied with 503. The separately defined customer workspace in
`CUSTOMER_RELEASE_STAGE_A.md` is dormant source, not an enabled backend or
production qualification. Historical slice-A provenance follows.

Source baseline: `a7ea10f3de27862f6c30d3c3848a60a2dfdcabe1`.
This source is not deployment authorization, runtime qualification, a signed
release, proof evidence or production readiness.

## Active frontend services and withheld API

`scripts/vercel/service-map.json` inventories twelve frontend services and the
required thirteenth API service. `vercel.json` activates only the twelve
frontends. It must not be represented as the completed governance platform.

| Service | Browser prefix |
| --- | --- |
| guardian-qs | / |
| guardianposse-grid | /guardianposse-grid/ |
| ai-governance-evidence | /ai-governance-evidence/ |
| forward-plan-engine | /forward-plan-engine/ |
| sovereign-wl-composer | /sovereign-wl-composer/ |
| guardian-crm | /guardian-crm/ |
| verified-legal-ai | /verified-legal-ai/ |
| kojie-tools | /kojie-tools/ |
| kojie-talent-scout | /talent-scout/ |
| lsoa-desktop-agent | /lsoa-desktop-agent/ |
| autospec | /autospec/ |
| bfs-recruiter-guide-reference | /bfs-recruiter-guide-reference/ |
| api-server | /api/ — BLOCKED, not an active service |

Talent Scout preserves the current Apps-menu URL rather than assuming that its
directory name is the URL. No speculative directory-name aliases are added.

## Service builds

Each frontend root is `artifacts/<service>` and its output is `dist/public`.
Its Vercel build command selects the shared helper with that exact service name.
The declared frozen install command disables lifecycle hooks and pnpmfiles.
It is source configuration only; the local verification scope does not install.

The helper requires Node 22 and existing workspace dependencies. It runs shared
declaration preparation, Nucleus SDK compilation, the existing Mac/Nucleus
software safety gate, selected frontend typechecking, and that frontend's build.
It does not import the application/API graph, install dependencies, open a port,
run the offline native packagers, execute proofs or activate workers.

`--plan` prints metadata without launching a child. Unknown selectors and
modified plans are rejected. Every failed/signalled/missing child stops the
remaining sequence. Output-directory ancestors cannot be symlinks or files.
The existing root/offline build commands remain unchanged.

`BASE_PATH` is selected per service, not inherited from a shared root setting.
`PORT=5173` is compile-time compatibility input, not a listener. The software UI
tests receive `NODE_ENV=test`; only the frontend build gets production mode.
No authentication flag, issuer, credential, tenant policy or local-account
setting is overridden. Cloud environment/secret scoping remains a later gate.

## Request paths and fallback

Top-level Vercel rewrites select a service and supply the prefix-stripped path
for static route lookup. Vercel preserves the original request path; the SPA
sees its original browser URL and uses the matching compiled Vite base.
The root frontend catch-all comes last, after reserved and sibling prefixes.

Service-level rules deny reserved API traffic with 503: the full API is absent,
not healthy or authenticated by a stub. `/api-server` is not an alternative
working backend. Known source/config paths and operator `downloads` and
`field-toolkit` paths are withheld with 404 before filesystem lookup, including
when copies happen to exist in the generated output. Missing assets/files
return 404 rather than falling through to the SPA HTML.

Existing static files are looked up before ordinary extensionless SPA deep links.
Paths with a dot that are not real files fail closed with 404; dotted client-side
identifiers need explicit review before claiming all possible links work.
The root app's additional Brown Federal HTML documents and the Composer's
`workspace.html` remain actual generated files, not replacements for each
other. Slash/directory behavior still requires real Vercel acceptance.

The tests include only a labelled documentary route model and source-contract
assertions. They are not proof of Vercel URL decoding, filesystem resolution,
deployment protection, authentication or browser navigation.

## Separate API implementation scope required

Do not point a Vercel function at the existing `src/index.ts` or assume that
exporting `src/app.ts` isolates side effects. The entrypoint invokes startup
tasks, seeds, migrations and schedulers. Imported routes also contain effects:
`desktop-agent.ts` and `hns.ts` initiate table setup; `hub-automations.ts`
starts a delayed periodic watcher.

Before enabling the API, inventory its request/import dependencies, isolate
schema provisioning and background jobs, preserve real Clerk/platform-token,
administrator and tenant checks, and identify incompatible WebSockets, local
filesystem and long-running operations. Unsupported features must remain
explicitly blocked, not simulated or silently omitted.

Frontend browser calls should use the same origin's qualified `/api` routes.
There are no server-side frontend callers in this slice requiring bindings.
A future private backend caller requires an explicit, reviewed caller binding;
browser code must never receive a private service binding or backend secret.

## Later dashboard and preview gates — do not apply automatically

- Root Directory must be the repository root. Verify service builds can access
  workspace packages and shared scripts outside each individual service root.
- Use Node 22, not the previously observed unqualified Node 26 setting.
- Services own their own framework, commands and output. Do not apply the
  QS-only output override, repository-root output, or the all-app build command
  as a replacement for the per-service configuration.
- Verify actual production-branch mapping and preview access protection.
  A draft PR does not prevent automatic CI or Vercel builds.
- Review output inventories, operator downloads and legacy-branded assets
  before authorizing any public exposure. Route denial is not artifact removal
  or a complete leakage assessment.
- Supply issuer/database/provider configuration only through approved secrets
  tooling. Approve real authentication, exact-job approval, SQL receipt and
  bounded-codec acceptance separately. Native activation remains withheld.
- Verify all prefixes, trailing slashes, deep-link refreshes, static assets,
  Apps-menu links, access controls and unknown-path behavior on a protected
  preview. Do not claim this step passed from source tests or compilation.

## Evidence and source inventory

Local tests/builds require a cleared application environment, kernel network
isolation, existing dependencies and private logs/output inventories. Record
the exact source fingerprints and command outcomes. Never infer real sign-in,
database, native, CRTA or proof success from static compilation.

New files remain unstaged in this scope. The previously committed unsigned
inventory does not cover these new edits; fingerprint them separately. A future
authorized publication preparation must refresh the inventory after tracking
the selected files, without promoting signature or readiness claims.

No staging, commit, push, PR change, Vercel change, deployment, service startup,
SQL query, provider call, proof, native worker or device command is authorized
by this document.

References:
- https://vercel.com/docs/services
- https://vercel.com/docs/services/config-reference
- https://vercel.com/docs/services/routing
