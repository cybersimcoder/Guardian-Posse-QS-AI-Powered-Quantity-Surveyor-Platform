# First core release: production governance acceptance

Status: **NOT_READY — source qualification is not production approval.**

## Controlled baseline and evidence scope

- Repository: https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
- Runtime source baseline: `d402c22b64908cf5fafa0145bd8fadeab18c678e`.
- Verified Git tree: `c0ffa197fddbff137f2a6370570c7b4bfa647057`.
- Prior checked head: `a53b598db8a277416dc1bc4e2115bcd68a9c79ab`, identical runtime source tree.
- Its GitHub audit, lint, source-regressions and ARCS checks passed.
- This acceptance work adds documentation, CI coverage and repairs two test mocks.
  It does not change runtime guards or attest to installation.
- Assessment date: 2026-10-05. Recheck source, signing trust, expiry and
  revocation immediately before any promotion; this document is not a
  permanently valid approval.

Scope: Apple Silicon Mac Hub and the existing ARM64 Sovereign Pi 1 and
pentesting Pi 2 roles. Required SpiderClaw delivery and supervision must be
qualified without overwriting an occupied role, service, port or state store.
A separate SpiderClaw Pi is not implicitly authorized. Other products,
containers and GP_RTOS qualification are outside this first acceptance.

## 1. Release baseline — SOURCE_VERIFIED

Exit criteria:

- [x] Independently read default branch and full tree from GitHub.
- [x] Confirm the tested runtime tree equals the merge result.
- [x] Preserve the working physical Mac and independent Pi identities.
- [ ] Assign a human release owner and record the exact component selections.
- [ ] Bind native build outputs and applicable configuration to this source.

Existing source builds and typechecks are source evidence only. Native package
assembly, effective enforcement, recovery and live readiness remain separate.

## 2. Action governance — SOURCE_BOUNDARIES_TESTED; LIVE_UNVERIFIED

Require verified identity, project ownership, bounded and revocable authority,
applicable policy, explicit approval where required, execution/tool evidence,
and a completed/denied/failed/expired/interrupted terminal outcome.

Qualification executed in isolation:

| Source suite | Passed checks | Evidence scope |
| --- | ---: | --- |
| Guardian governor PostgreSQL integration | 24 | Disposable database; fixture authority; no hardware action |
| Dogfooding PostgreSQL integration | 4 | Registered fixture keys, quorum, replay, drift and revocation |
| Dogfooding cryptographic boundaries | 6 | Fixture bytes and temporary keys; no real release approval |
| Pi command lifecycle | 5 | Lease/lifecycle source behavior; no remote command |
| SpiderClaw read-only command | 12 | Bounded command implementation, not installed enforcement |
| SpiderClaw project scope and command boundaries | 8 | Repaired test fixtures retain real admin middleware |
| Release/dry-run and approval-effect Node suites | 25 | Fixture signatures and simulated effects only |

Total: 84 passed source checks; zero skipped in these completed checks.
The initial combined run failed collection for two SpiderClaw suites because
their mocks omitted `requireAdmin`. The fixture repair uses the actual module
exports rather than an allow-all admin replacement; all eight affected checks
subsequently passed. These fixture repairs were not present in the original
runtime baseline and are review changes, not historical baseline evidence.

Reproduce PostgreSQL integration using the disposable harness only:

```sh
env -i PATH="$PATH" HOME="$HOME" LANG=C.UTF-8 EPHEMERAL_PG_PORT=54865 \
  bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  src/routes/guardian-governor.postgres.integration.test.ts \
  src/routes/sovereign-dogfooding.integration.test.ts
```

Check the port is unused first. The harness creates and destroys its own
database; do not supply a real development or production connection.

Live acceptance still needs a workflow-by-workflow coverage register. Every
selected application/agent needs its own governance adapter and versioned
compliance mapping; a collector or catalogue entry does not govern all apps.
Mappings and synthetic tests do not establish compliance or vendor internals.
The v1 governor adapters do not demonstrate external side effects.

## 3. Release media — BLOCKED

The first-core contract requires exactly:

- `mac-hub-arm64.pkg` — actual Mac Hub media, not the legacy Offline Edition DMG.
- `pi-fleet-agent-linux-arm64.tar.gz` — actual ARM64 fleet kit for both roles.
- An externally controlled release signer and independently pinned trust.
- Applicable Apple signing, notarization/stapling, Gatekeeper validation and
  verified executable architecture on macOS.

No matching qualified media or native signing evidence was established in this
assessment. Linux builds cannot substitute for Apple Silicon or ARM64 device
acceptance. Do not generate a replacement trust key just to clear this gate.

Use the existing signer/verifier contract in
`scripts/offline/core-release/README.md`. Private keys stay outside the repo and
release directory. Do not paste them into chat or environment variables.
Checksums bind bytes but do not authenticate an issuer.
The core verifier currently remains `NOT_RELEASE_READY` after integrity checks;
it is not a complete production-acceptance or promotion engine.

## 4. Native installation qualification — BLOCKED

No physical host was accessed, restarted, updated, disconnected, enrolled or
scanned during this assessment. No remote hardware authority is inferred.

First obtain read-only observations from each existing host. From its existing
checkout, with an already trusted Node executable:

```sh
# Mac only; does not pull, install, restart or change networking.
node scripts/offline/dry-run-installation.mjs \
  --role machub --expected-commit d402c22b64908cf5fafa0145bd8fadeab18c678e --json

# Sovereign Pi 1 only.
node scripts/offline/dry-run-installation.mjs \
  --role pi1 --expected-commit d402c22b64908cf5fafa0145bd8fadeab18c678e --json

# Pentesting Pi 2 only.
node scripts/offline/dry-run-installation.mjs \
  --role pi2 --expected-commit d402c22b64908cf5fafa0145bd8fadeab18c678e --json
```

Exit 2 is expected NOT_RELEASE_READY, not installation failure. Exit 1 is an
invalid invocation or unavailable diagnostic. An old/dirty checkout is an
explicit gap: do not pull or erase its changes to make the result green.
If the script is unavailable, report that gap rather than executing a network
response or borrowing a different source pin. Commands depend on existing
runtime/toolchain configuration; they are not proof of correct target ports.
Review outputs locally for sensitive material before supplying evidence.

Then authorize a distinct maintenance window after backup/restore acceptance.
Stage separately; preserve existing toolchain, gateway, state, keys, Pi roles,
static crossover and Wi-Fi internet. Acceptance must retain:

- Native source/UI freshness and route identity, not merely a listening port.
- Hub automatic sign-in startup; manual Electron attach and quit without
  stopping an installed supervisor.
- Required SpiderClaw supervision and bounded restart/degraded behavior.
- Local model inventory and separately authorized model execution.
- Signed, owner-bound enrollment and fresh Pi receipt continuity.
- Exact-byte Nucleus acceptance and preserved credentials.
- Database restore and custody recovery; interrupted-command terminal outcomes.
- Independently observed denial, revocation and applicable enforcement.
- A separately scoped reboot and power-on-gap assessment.

Login-start Hub operation does not prove pre-login or pre-OS protection.
Recovery acceptance must precede cutover. Do not execute the generic installer
over the known working runtime.

## 5. Evidence custody and independent review — BLOCKED

Retain exact artifact hashes, source/configuration bindings, signed installation
and execution receipts, approved scope, failure/recovery observations, signer
trust history, expiry/revocation state, and explicit limitations. Bind review
signatures to the exact release and evidence digests.

The customer-ready dogfooding gate requires seven distinct, non-owner identities:
one training approver plus BUILDER, INSTALLER, ADVERSARIAL, EVIDENCE,
PRODUCT_BOUNDARY and PLATFORM reviewers. None is assigned or approved here.
Test fixture identities and generated test keys do not fill these roles.

Customer evidence and payload signing use separate authorities. Reverify
immutable sources, full content bindings, signatures and drift at evaluation
and export. Hash-only learning candidates are not an executed training run.

## 6. Production pilot — PROPOSED / NOT_ACTIVATED

Pilot scope: operator-confirmed Mac Hub, Sovereign Pi 1 and pentesting Pi 2
only. Existing identities and authorized endpoints must be verified before
admission. No web target, standalone Pi, active mission, OS replacement or
network change is added.

Required admission record:

- Named release owner, accountable operator and independent approvers.
- Signed release/evidence references and fresh per-component acceptance.
- Explicit UTC start/end, observation period and approved action/target bounds.
- Recovery acceptance, stop access and incident/escalation responsibilities.
- Separate technique-specific Pi 2 authorization for any active testing.

Stop admission/new actions on expired/revoked identity or authority, evidence
drift, unverifiable signatures, missing terminal outcomes, unapproved actions
or egress, failed required services, or inability to retain evidence.
Observe and retain the failure; do not improvise containment or destructive
rollback beyond an approved response. Passive telemetry is not active authority.

Production promotion remains blocked until gates 3–5 and pilot admission pass
with live evidence. Missing evidence is NOT_READY, never an inferred success.

## Immediate handoff

Supply sanitized read-only host observations and identify the externally
controlled native build/signing process. Do not send passwords or private keys.
After reviewing those observations, approve a separate staged qualification
window with recovery and stop criteria. No installation, mission or production
promotion has been performed by this document.
