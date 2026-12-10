# Sandbox–desktop non-CUI development baseline

## Authority and current status

The operator approved **non-CUI development only** for collaboration between the
prototype sandbox and the VPN-connected desktop. This records the development
scope and release process; it is not an accepted installed baseline, CMMC
determination, network authorization, or permission to deploy.

**Current disposition: PREPARATION ONLY — DESKTOP HANDSHAKE NOT ESTABLISHED.**

Use the [operations manual](GUARDIAN_POSSE_OPERATIONS_MANUAL.md) as the single
operator entry point. This supplement defines development collaboration, not a
second installer. Preserve the working Mac under the existing
[production baseline process](MAC_HUB_PRODUCTION_BASELINE_PROCESS.md).

## Boundary and permitted information

| Area | Permitted development use | Boundary |
|---|---|---|
| Prototype sandbox | Approved source, synthetic fixtures, non-CUI changes, builds and tests | No production database copies, CUI, production secrets or private signing keys |
| Working desktop | Observation of the existing baseline; separately authorized native candidate acceptance | No automatic reinstall, source overwrite, service restart or database changes |
| VPN | Explicitly approved source-to-device service traffic | Membership is not user identity, command authority or proof of an allowed route |
| Production identity | Verify intended issuer, approved application origins and subject/ownership mapping | Do not copy production credentials into development or merge records by email |
| Signing system | Independently approved exact-artifact signing after review | Private Apple, release and governance signing keys remain at their approved signers |
| Return evidence | Allowlisted results, hashes, versions, approvals and signed acknowledgements when supported | No tokens, environment dumps, raw customer records or unrestricted logs |

Non-CUI does not mean public. Review source, vulnerability findings, build logs
and device metadata before sharing. Restrict access to authorized participants.
Do not use this boundary to declare the desktop or sandbox outside CMMC scope:
administration, security-protection functions and connections require separate
documented asset and information-flow decisions.

## Responsibilities

- **Operator / accountable owner:** approves the named desktop, data boundary,
  source of truth, identities, exact changes and release disposition.
- **Sandbox development:** prepares reviewed candidates and retains source-bound
  test results, failures and known limitations. Cannot approve its own evidence
  as independent desktop acceptance.
- **Desktop operator / approved local agent:** reports the actual installed
  baseline and executes only separately scoped approved actions.
- **Reviewer and signing authority:** reviews exact candidate bytes, applicable
  QA evidence and outstanding risks before signing or approving promotion.

One person may hold multiple organizational roles only where the approved
policy permits it. Do not fabricate a second reviewer or treat automated
checks as human approval.

## One controlled change cycle

1. **Observe:** identify the intended desktop and source repository; record
   exact source revision, dirty/clean state, platform, delivered release and
   recovery reference. Never discard local changes to obtain a clean result.
2. **Scope:** record a change identifier, purpose, owner, affected components,
   non-CUI inputs, allowed actions, expected results and rollback boundary.
3. **Develop:** use an isolated branch/worktree and approved dependencies.
   Preserve source provenance and lockfiles; do not push or merge automatically.
4. **Review and test:** retain the exact diff, reviewer disposition, targeted
   tests, dependency/security results, build outcome and unresolved failures.
   Missing or skipped checks remain explicit; a checksum is not a signature.
5. **Package:** bind artifact digest, source revision, dependency inventory,
   applicable SBOM and QA results to the same candidate. Mark unsigned candidates
   **UNSIGNED / NOT APPROVED FOR DEPLOYMENT**.
6. **Verify on desktop:** only after receiver identity and exact action approval,
   verify delivered bytes and trust, then perform scoped native acceptance.
   Cloud test results do not prove Mac execution or existing-record preservation.
7. **Sign and promote:** independently verify applicable Apple code/package
   signing and notarization, publisher signing and governance acceptance.
   These are distinct checks. Signatures do not turn failed QA into a pass.
8. **Close:** retain the accepted or rejected outcome, actual deployed identity
   where applicable, receiver acknowledgement and recovery result. A failed,
   denied, expired, interrupted or unverified outcome is never relabeled success.

Keep a reviewed functional baseline separate from a customer-ready release.
Do not advance past a gate by changing its definition.

## Reciprocal handshake contract — required before automation

This is the required contract, **not a claim that a live receiver implements it**.
Use an existing approved receiver if it supports these properties; do not create
another background agent or broad remote shell to bypass a missing capability.

**Sandbox sends:** protocol/schema version, unique request identifier, intended
receiver identity, approved workspace/project scope, non-CUI declaration,
requested read-only capability, fresh challenge and expiration. No executables,
credentials or private records are part of the first handshake.

**Desktop returns:** the same request/challenge and intended scope, observed
device identity, supported protocol/capabilities, observation time, current
source/release identifiers where locally authorized, and an explicit outcome.

**Admission:** validate the reply using an independently established receiver
identity, challenge freshness and exact scope. Reject replay, wrong device,
expired authority and unsupported capabilities. Transport TLS or VPN membership
alone cannot supply application-level enrollment or permission to execute.
Unsigned observations may be retained as **unverified**, never as authenticated
acceptance. Hashes alone cannot establish authorship.

**First exchange:** a read-only capability/identity acknowledgement only.
No automatic upload, installation, shell execution, signing, source adoption,
account linking, data synchronization, firewall change or remediation.

**Later artifact exchange:** explicit owner approval binds exact bytes,
recipient, direction and allowed operation. The receiver returns its actual
verification and execution outcome. Retain partial results before retrying;
never repeat an installation merely because its connection was lost.

## Evidence and CMMC alignment

Maintain a controlled record of:

- Asset roles, boundary diagram, information flows and service responsibilities.
- Named identities, access approval, MFA applicability and revocation.
- Configuration/source baseline, change approval and exact release inventory.
- Vulnerability/dependency review, remediation disposition and regression evidence.
- Time-stamped attributable actions and completed/denied/failed outcomes.
- Backup, recovery, preservation of existing records and incident handling.

Map these records to the maintained CMMC Level 2 requirements and assessment
objectives with an identified mapping basis and reviewer. This process addresses
part of operational evidence preparation, not the full assessment scope.
Documentation, mappings and test counts do not automatically satisfy objectives.
The organization-selected audit-retention minimum is one year; actual storage,
access protection, retrieval and recovery still require verification. Do not
silently shorten it or automatically delete historical records.

## Observations from this preparation

| Item | Observation | What remains unknown |
|---|---|---|
| Data decision | Operator selected non-CUI development only | Actual source/input review and continued enforcement |
| Desktop selection | Operator confirmed the registered MacBook Pro as the intended development desktop | Fresh receiver identity and application-level authorization |
| Tailscale integration | Connected API inventory returned one authorized macOS device; detail read reported incoming connections not blocked by the device setting | Live reachability, effective ACL/grant behavior and receiver service; the device flag does not prove any of these |
| Device freshness | Provider last-seen value: `2026-11-24T16:13:43Z` | Current online state; this historical value is not a fresh handshake |
| Current Replit runtime | Tailscale binaries available; status command exited 1; no running `tailscaled` process or standard socket was observed, and bounded custom-socket discovery found none | Not the operator-selected VPN source; installed tools and API credentials do not establish a live data-plane connection |
| Intended sandbox | Operator identified the deployment at `guardianposse.ai`, rather than this development runtime | Its actual desktop VPN route and existing receiver capabilities |
| Sandbox public entry | Public landing page loaded; a browser visit to `/kojie` redirected to `/sign-in?next=%2Fkojie` | Existing-account sign-in, authorized Hub visibility and desktop connection evidence; the sign-in handoff timed out |
| Application identity | Workspace management check reported managed Clerk; operator described a separate production login and `guardianposse.ai` sandbox connection | Exact intended production issuer, domain admission, subject/ownership mapping and real sign-in/readback |
| Desktop baseline | Existing maintained Mac baseline procedure located | Installed source/release, local modifications, signed receipts, recovery and native acceptance |
| Signed deployment | No deployment exchanged by this work | Candidate-specific QA approval, signatures, Apple notarization where applicable, receiver acceptance |
| Separate White Label cloud path | Prior existing-key SSH observation ended with exit 255 | Cause and authorized repair; this is not a finding about desktop VPN reachability |

No desktop contact, live handshake, authentication migration, key export, VPN
policy change, source push, installation or production promotion occurred during
this preparation. No direct-IP fallback or network probe was attempted. The
intended desktop and sandbox are selected. The immediate gap is completing
existing-account sign-in at the designated sandbox to inspect its approved
receiver path. Do not create a replacement user or change identity providers.
The current workspace's lack of an observed VPN client is not proof that the
designated deployment lacks that connection. Do not enroll a replacement node,
generate access keys or modify VPN policy without a separately bounded change
decision.
