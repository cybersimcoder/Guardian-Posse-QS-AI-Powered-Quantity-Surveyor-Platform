# First-party Hub runtime acceptance

## Product requirement

Prove the products on our own systems before presenting them as working customer
installations. Every advertised connection must have an authenticated, bounded
data path and demonstrated protection. Protection is required from computer
power-on, not merely after opening the GUI.

Do not equate running processes, HTTP 200, configured products, readiness labels,
source tests, or signed operator statements with an enforced runtime control.
Each claim needs an exact target, source identity, test, observation, scope and
freshness. Unknown, failed and blocked checks cannot count as passes.

## Full twelve-frontend source preparation

The current compilation-only handoff review and source-publication blocker are
documented in [Twelve-frontend Mac rebuild](MAC_TWELVE_FRONTEND_REBUILD_HANDOFF.md).
That review does not authorize a Mac command or service change.

The full Mac Hub target includes twelve frontend build outputs, not just the
Guardian QS dashboard. The isolated compiler already discovers every supported
frontend. Full shared startup now includes all eleven siblings alongside
Guardian QS, including the BFS reference deck.

| Frontend | Default local port | Base path |
| --- | --- | --- |
| Guardian QS | 5173 (configurable `GUARDIAN_PORT`) | `/` |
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

`CORE_ONLY=1` deliberately skips the eleven siblings; unset/`0` selects full
startup. Do not silently overwrite an operator's existing configuration.
Whether the working Mac currently uses reduced mode has not been established.
Collision checks must cover every selected port before startup, including
collisions with a customized Guardian QS port. Serving uses the same base paths
as compilation, loopback binding and strict ports; it must not select another
port silently. Readiness polls every selected frontend, including the deck.

These are source changes and development-fixture tests only. No new native
build, source promotion, source-overlay application, installation, credential
transfer, service restart or cutover follows from their preparation. Preserve
the retained build and working Mac. A future separately approved rebuild must
use a newly reviewed source identity; do not modify the already inventoried
retained stage or call it the new candidate.

The regression gates are `test-hub-twelve-frontends.cjs`,
`test-build-isolated-mac-hub.cjs`, `test-hub-start-contract.mjs`,
`test-check-hub-port-collisions.sh` and the Hub URL resolver tests. They check
source/build/startup/readiness/routing parity and synthetic all-twelve compiler
outcomes without starting the Hub, PostgreSQL or a browser. Synthetic compiler
outputs are not twelve real Mac builds. A failed frontend cannot be hidden by
later successful targets.

Actual Mac qualification still requires all twelve output inventories,
selected-port ownership, local page/asset delivery and applicable authenticated
workflow/denial evidence. HTTP page readiness is not full workflow acceptance.
Do not change authentication or infer shared owner authority to make a frontend
available. Native containment admission remains separately blocked.

## Sequence

1. **Observe the existing Mac without disruption.** Establish OS/architecture,
   source identity, supervision, actual listeners and browser/API addresses.
   Preserve the running GUI, Hub, configuration, keys, database, model/Nucleus
   custody, enrolled Pi roles, relay history, Ethernet and Wi-Fi.
2. **Inventory actual connections.** Hub UI/API, local account identity,
   governance and audit journal, local-only model, Nucleus, SpiderClaw,
   independent Sovereign Pi 1/pentesting Pi 2, Edge and configured cloud relay.
   A proposed SpiderClaw Pi is not an existing third enrolled node.
3. **Verify authenticated reads.** Actual signed-in UI/API round trips must agree
   on the owner and target. Check fresh signed node evidence, source version,
   sequence continuity and receiver-bound relay acknowledgements.
4. **Exercise governance safely.** Use a dedicated owned test workspace and a
   reviewed harmless action. Verify identity, policy, approval, execution,
   terminal outcome and independently verifiable receipt. Test unauthorized,
   wrong-owner, revoked, expired, replayed and tampered requests. No live action
   or real customer mutation is authorized solely by this checklist.
5. **Verify effective cybersecurity.** Distinguish inbound firewall, outbound
   policy, application authentication, signed enrollment, update integrity,
   storage custody and protected management access. Installation or an enabled
   flag is insufficient; perform bounded negative tests against controlled
   targets under a separate exact scope. Never relax authentication to repair
   a disconnected client.
6. **Qualify power-on behavior in a maintenance window.** Identify firmware/OS
   protections before the Hub can run, including disk-unlock limitations. Then
   prove the OS-stage guard and supervised services start without launching
   Electron, and governed actions remain denied until identity, policy and
   evidence are valid. Test restart, failure, recovery and offline operation.
   The current next-login Hub policy alone does not satisfy power-on coverage.
7. **Bind customer claims to results.** Retain measured, bounded evidence and
   separately qualify release bytes, signatures, architecture and native
   signing/notarization. Self-testing is necessary but does not replace
   independent review or customer-release acceptance.
8. **GP_RTOS follows this pass.** Reuse the proven runtime acceptance contract
   in its installation harness. Do not install GP_RTOS or assume a native
   appliance/kernel protection claim from a POSIX demonstration.

## Initial assessment, 2026-10-03

| Check | Evidence obtained | Disposition |
|---|---|---|
| Corrected Mac review source | Immutable private source and manifest; prior API typecheck/build passed | Source-only; not installed-hardware proof |
| Governance, offline proof, Pi chain, application egress regression | 52 tests passed in the current Linux workspace; controlled/mock fixtures | Source/control regression only |
| Published service | Deployment metadata verified; site and `/api/healthz`, `/api/health` returned HTTP 200 with expected page/JSON types | Reachability only |
| Published protected reads | Anonymous readiness, signed-fleet, journal and Governor reads returned JSON HTTP 401 | Denial observed; authenticated flows untested |
| API path resolution | Published `/api-server/api/...` probes returned SPA HTML, while `/api/...` reached JSON API responses | Never count SPA HTTP 200 as API health |
| Broad workspace checks | Earlier workflow logs show failing test/security gates, stale inventory/integrity and unverifiable audit checks | Blocked; logs are not a fresh Mac scan |
| Runtime connections | Logs show rejected heartbeat/telemetry requests and mail authentication failures | Require client/target identification; do not assume these are our enrolled nodes |
| Physical Mac/Pi/Edge | No fresh target-local evidence in this pass | NOT_VERIFIED |
| Power-on protection | Existing policy is Hub-after-sign-in/manual Electron | Requirement gap; no startup changes made |
| Packaged receipt regression | Source-only snapshot lacks required compiled release assets | BLOCKED_BEFORE_COLLECTION |
| Customer installation readiness | Native release/hardware and full acceptance gates unresolved | NOT_READY |

The isolated review source, current workspace, published deployment and installed
Mac are distinct targets. A pass on one must never be copied onto another.
No services were restarted, credentials replaced, active scans performed, or
physical network settings changed during the initial assessment.

### Retained target addresses, updated 2026-10-04

- Mac Hub: operator reports DHCP `192.168.68.50`; older `.54` records are not
  current-address authority. The prior Hub baseline used HTTP port 8080 and
  GET `/health`; current service binding has not been independently verified.
- Mac mini: retained operator field record `192.168.68.59`, observer-only.
- Sovereign Pi 1: retained operator field record `192.168.68.61`, independent
  defensive observer.
- Pentesting Pi 2: retained operator field record `192.168.68.62`, independent
  test-origin role; this does not authorize new active testing.
- Static `10.0.0.0/24` Ethernet remains separate and unchanged.

Bounded HTTP requests from this workspace to the reported Hub on ports 80 and
8080 timed out at connection establishment. This is a failed observation path,
not proof that the Mac Hub is down. No current connectivity result was obtained
for the Mac mini or Pis, and they were not probed. Earlier exact-target active
test scopes must not silently carry over to the changed Hub address.