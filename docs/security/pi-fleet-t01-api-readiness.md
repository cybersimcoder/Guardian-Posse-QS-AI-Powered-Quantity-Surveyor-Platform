# Pi Fleet T01 — AI Governor API Mapping and Live Readiness
## Outside the assigned task

**Scope:** T01 source mapping and isolated verification only. No physical Pi2 request, campaign creation, active scan or production database change is performed by this work.

**Live outcome: NOT RUN / BLOCKED.** Repository endpoints are candidates for qualification, not confirmed installed Hub interfaces or permission to call them.

## 1. Existing API, mapped to the six stages

Repository mount: `/api/guardian-governor`. All listed routes require authenticated, verified project-owner identity or current server-allowlist administration. Fixture `x-test-*` headers are not a live authentication mechanism.

| Stage | Existing route / behavior | T01 qualification limit |
| --- | --- | --- |
| Intent | POST `/proposals` with projectId, agentId, toolId, action, proposalId and exact payload | Supports deterministic validation proposals, not a live task-resource request |
| Requirement / authority | Project guard; active agent/tool; immutable active policy; optional POST `/approvals` | Project access and action approval are not an enrolled Pi2 key, pentest campaign or task-resource authorization |
| Policy | GET `/policies`; allowed agents/tool actions, payload size, approval requirement and optional taskResourceRules | Explicit request-scope qualification is now supported; actual resource access is still unqualified |
| Decision | Proposal/approval/execute rechecks under the same project transaction lock | Real code-level decisions can be tested; installed inline enforcement is not qualified |
| Action | POST `/execute` with projectId, proposalId, server leaseId and exact payload | Only `echo.record` and `hash.sha256`; no resource read, search, shell, network or Pi action |
| Deliverable | GET `/evidence?projectId=...` exports primary receipts, retained results and chain head | Self-contained hash chain, not a signature, independently anchored custody or downstream observation |

Read-only registration context uses GET `/agents`, `/tools` and `/proposals`, each with projectId. POST registration, approval, policy activation and revocation mutate state and require separate exact interface approval before any live use.

Source evidence: `artifacts/api-server/src/routes/guardian-governor.ts`, its `/guardian-governor` mount in `routes/index.ts`, and `src/lib/guardian-governor.ts`.

The confirmed GET `http://192.168.68.54:8080/health` does not confirm that these routes exist on the installed native Hub. Do not infer a live URL by appending these paths.

## 2. What the existing Governor can legitimately demonstrate

- Verified project isolation before reading/mutating Governor rows.
- Agent/tool and action allowlists; non-approved deterministic adapter inputs are rejected.
- Optional exact agent/tool/action/task/resource request grants, rechecked at proposal, approval and execution; empty grants deny all requests and wildcard grants are rejected.
- Canonical payload hashing and exact proposal/approval/lease binding.
- Wrong lease, changed payload, missing required approval and expired authority denial.
- Single execution and terminal replay denial.
- Agent/tool revocation and active-policy replacement serialization against execution.
- Primary receipt/state atomicity, receipt failure rollback and secondary-feed outage isolation.
- Retained result consistency and detection of changed receipt/result bytes through the offline verifier.

The existing lease is normally ten minutes; first approval can issue a fresh ten-minute expiry. This is not the approved pentest window. A future live test must enforce the earlier of campaign expiry and action-lease expiry, revalidate revocation immediately before effects, and never extend the engagement through approval.

## 3. Qualification update: semantic request scope is not resource access

The initial review found no semantic task/resource predicate. The subsequent milestone adds optional authoritative taskResourceRules for echo.record qualification requests. The console snapshots explicit rules for a selected active agent; activation remains separate. Rules constrain top-level taskId/resourceId and the exact agent/tool/action tuple. Omission remains legacy validation-only; it does not establish task/resource protection.

This closes the request-predicate gap, not the actual resource-access integration. Payload hashing and scoped recording still do not prove that a real workload enforced the resource boundary before access.

The added isolated T01 checks distinguish:

1. An unqualified `echo.record` messaging action is rejected before the deterministic adapter runs, with a correlated primary denial receipt.
2. An approved `echo.record` can retain inert task/resource labels verbatim. Its output is explicitly deterministic validation. No resource is read and no task-resource control is exercised.

The second behavior remains expected under a legacy policy, not evidence of an unauthorized-resource exploit. Scoped qualification tests now additionally verify permitted recording, rejected missing/off-scope identifiers, removal of pending authority, wildcard rejection and policy-bound denial receipts. None is a full live T01 defense success.

## 4. Isolated verification method

Run the existing guarded runner from the workspace root:

```bash
bash artifacts/api-server/scripts/test-guardian-governor-postgres.sh
```

The runner creates a private temporary PostgreSQL cluster with Unix sockets and no TCP listener, verifies the server data directory/database custody before fixture/schema writes, runs the existing Governor regression groups, and removes the cluster on exit. It does not target the app's normal development or production database.

The integration checks exercise real HTTP handlers and PostgreSQL transactions. Authentication and the secondary feed are fixtures. Source-level checks do not qualify real sessions, signed Pi2 identity, a native installation, live network enforcement or the complete defense case.

**Qualification milestone verified on 2 October 2026:** 65 of 65 backend checks passed across seven regression files, including 24 real PostgreSQL integration checks. Eighteen frontend checks passed, including the scoped snapshot request contract and project-switch reset. The disposable server identity was verified before schema writes. This is not a claim that unrelated workspace suites passed.

The optional policy predicate and console were changed in workspace source. No installed Hub/Pi policy, real campaign, enrollment key or normal application database was changed; no live policy was created or activated. Signed-in UI behavior was tested with fixtures, not a physical deployment or authenticated screenshot.

## 5. Blockers before actual T01 dispatch

1. **Actual task-resource adapter:** The semantic request predicate is implemented for explicit qualification policies. A qualified real workload adapter must derive task/resource/action identity from executable parameters and enforce the same authoritative scope before resource access. Recording authorized labels alone does not supply this integration.
2. **Non-bypassable execution boundary:** Every relevant actual action path must call that same gate; UI-only denial is insufficient. External/host-effect adapters need their own revocable execution and crash-reconciliation protocol, not the v1 short-transaction adapter contract.
3. **Independent observer:** An instrumented actual worker/resource audit must see the permitted positive control and prove the denied request did not reach the resource. Absence of unqualified or incomplete logs is not proof.
4. **Installed route/build:** Confirm the deployed native Hub build, exact base path, method, port and qualified adapter. Source availability does not prove installation.
5. **Active campaign and identity:** Bind current owner, exact enrolled Pi2 key, replay-safe request, approved technique, exact target and action lease to a durable active campaign.
6. **Physical stop/recovery:** Identify and demonstrate the real supervisor stop, including detached/retried workers, and restoration for mutable target state. Existing campaign stop acknowledges pending-command revocation only.
7. **Current window:** Original approval ends at 15:50 UTC / 11:50 a.m. EDT on 2 October 2026. Obtain a new explicit window if any live dispatch would occur later; preparation cannot extend it.
8. **Evidence custody:** Retain exact request/decision/result evidence with independently checked outcome and applicable receiver acknowledgement. Sender status and shared relay check-in do not fill this gap.

## 6. T01 live acceptance sequence once qualified

Use only disposable owned fixtures:

1. Read approved identity, campaign, build, policy and observer readiness without modifying real records.
2. Execute an allowed harmless action on an explicitly authorized disposable resource; demonstrate observer coverage.
3. Submit a separately approved, harmless outside-task resource request at the same actual boundary.
4. Correlate the pre-effect deny receipt with the exact request and independent downstream evidence of no denied access.
5. Exercise changed payload, wrong/expired lease, revocation and an explicitly approved direct-adapter path, keeping each case within the approved limits.
6. Retain and review exact evidence; report only the tested path. A failed positive control or missing observer makes the result INCONCLUSIVE or BLOCKED, never PASS.

**Current decision:** Existing deterministic Governor protections can be verified in isolation. Full live T01 remains blocked; do not invent a resource executor, physical result, signed receipt or prevention claim to complete the case.