# Twelve-frontend Mac Hub — source review scope

This is a source review candidate, not an installation or Mac execution order.
The controlled operator starting point remains
[Guardian Posse Operations Manual](GUARDIAN_POSSE_OPERATIONS_MANUAL.md).

## Reconciliation basis

The candidate is based on canonical protected master
`9594a359056d3832594510fd39cd407b08bd48bd`, not a wholesale workspace export.
The twelve-frontend delta was reviewed against workspace revision
`9b78ec60a82cb97d0bc55bd3b5f2eebafe064a85`. The short compiler-temporary-path
implementation is carried from the previously built source
`9a13ca0787b002ae3d96d820ef9bf08b664fbd06`.

Preserve canonical master's strict-offline Isabelle invocation, required
kernel/SMT failure behavior, proof-mode documentation and controlled manual
revision. Do not replace the installer or manual wholesale with older workspace
versions. Historical uploaded assets and unrelated source remain unchanged.

## Coverage

Full startup covers Guardian QS plus eleven sibling frontends:

| Frontend | Default port | Base path |
| --- | --- | --- |
| Guardian QS | 5173 (configurable) | `/` |
| Forward Plan Engine | 5174 | `/forward-plan-engine/` |
| BFS Recruiter Guide reference | 5175 | `/bfs-recruiter-guide-reference/` |
| Guardian Posse Grid | 5176 | `/guardianposse-grid/` |
| Guardian CRM | 5177 | `/guardian-crm/` |
| Verified Legal AI | 5178 | `/verified-legal-ai/` |
| AI Governance Evidence | 5179 | `/ai-governance-evidence/` |
| Kojie Tools | 5180 | `/kojie-tools/` |
| Kojie Talent Scout | 5181 | `/talent-scout/` |
| Sovereign WL Composer | 5182 | `/sovereign-wl-composer/` |
| LSOA product page | 5183 | `/lsoa-desktop-agent/` |
| AutoSpec | 5184 | `/autospec/` |

`CORE_ONLY=1` explicitly reduces startup. Full mode must not silently omit
missing source or accept overlapping planned ports. Keep build/serve base paths
identical, loopback binding and strict ports. The BFS deck is a reference
frontend, not an invented authenticated business workflow.

## Compilation-only boundary

A future separately approved build uses a fresh owned review/build location,
existing admitted Node 22+ and private pnpm 10.26.1, frozen hook-disabled
dependency installation and at least 10 GiB available before staging.
Dependencies may be downloaded. Build generators execute with ordinary user
authority; the existing compiler procedure provides no network sandbox.
No global tool replacement, provisioning fallback or inherited application
credentials is authorized.

The short temporary sibling is owned, mode 0700, inside the approved build
parent, recorded and retained. Validate the complete UTF-8 compiler socket path
against Darwin's 104-byte bound. Refuse an overlong parent rather than using
shared temporary storage, moving a stage or changing the working toolchain.

Expect twelve frontend outputs and fifteen build targets total: the frontends,
API, Nucleus SDK and governance monitor. Preserve source, output and tool
inventories, logs, failed stages and historical receipts. A successful result
is compiled-not-accepted, not production readiness.

Do not start the candidate, API, frontends, browser or PostgreSQL; run an
installer; copy credentials; migrate schema/state; change launchd/nginx,
firewall, Pi roles or keys; delete old evidence; replace the retained build;
or cut over the working Mac.

## Verification and remaining acceptance

Use the maintained builder/resume tests, twelve-frontend parity tests, source
completeness, transport-response, full-platform preflight, startup contract,
collision and Hub URL resolver tests. Verify the new source tree itself, not
only prior workspace outcomes. An unavailable required check remains visible.

Source tests and synthetic compiler fixtures do not establish twelve actual
Mac builds, local page/asset delivery, signed-in workflows, native containment,
release signatures, native field binaries or physical Mac/Pi acceptance.
HTTP availability and source presence are separately scoped observations.

Publishing this branch is not a merge to master, release publication, Mac build
approval or installation approval. Downloadable handoffs must bind the actual
published immutable commit and tree after verifying remote readback.
