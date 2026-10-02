# GP Grid Pi Fleet Defense Study
## Pi2 penetration-test runbook and rules of engagement

**Prepared:** 2 October 2026  
**Status:** PREPARATION ONLY — NOT AUTHORIZED FOR LIVE EXECUTION  
**Purpose:** Move the existing Pi Fleet defense case from modeled scenarios to bounded, reproducible observations of Guardian Posse's own software and explicitly approved relay interfaces.  
**Execution lead:** Named human operator, using the existing Pen Testing Pi2.  
**Evidence reviewer:** A different named person wherever possible.  
**Scope owner / approver:** To be recorded before execution.

This document is a test plan, not a finding, certification, authorization to attack a public service, or claim that any control works. No tests, scans, capture jobs, tool installations, account creation, re-enrollment, key rotation, isolation, or containment were performed to prepare it.

## 1. Start here: what we are defending

The study belongs to GP Grid's **Pi Fleet / Defense case**, at the existing `/pi-fleet/defense-case` application route. Its current browser replay is synthetic. The production receipt and relay panels are separate observations; they do not establish that the replayed actions were actually blocked.

The five existing scenarios are:

1. **Outside the assigned task:** an agent attempts an action beyond its delegated resource and task.
2. **A tool becomes a message board:** an agent uses a shared tool outside its declared purpose.
3. **Data leaves through a relay:** an outbound flow attempts to send data without an approved authenticated destination and release decision.
4. **Untrusted file reaches a worker:** a file crosses ingest or parsing boundaries without approved provenance and sandbox controls.
5. **A stolen key enrolls a device:** possession of a credential is mistaken for authority to enroll or execute.

The intended protected assets are the task and action-authority records, tool-purpose policy, scheduler, file custody, node enrollment and signing credentials, operator identities, telemetry ingestion, relay transport, evidence storage, and the accuracy of the Pi Fleet display.

**Defense hypothesis:** An unauthorized operation is rejected at the deployed enforcement boundary before the protected effect, produces attributable evidence, and is shown truthfully in GP Grid. A permitted control operation must also work, so a disconnected or universally denying system cannot be called a successful defense.

### Four different proof questions

| Question | Evidence required | What it does not prove |
| --- | --- | --- |
| Is Pi2 reporting? | Fresh owner-bound receipt verified against its enrolled active key; both issue and receipt times checked | Hardware attestation, local Hub connectivity, or successful scanning |
| Did a relay deliver this result? | Exact artifact digest, receiver acknowledgement tied to that digest, and reconciliation against a retained receiver record | That the artifact came from an actual hardware capture |
| Did the control reject this request? | Real boundary request, policy/version and decision, correlated denial before dispatch | That all alternate dispatch routes are blocked |
| Did the prohibited effect not occur? | Independent downstream observation with tested visibility and an allowed positive control | Universal non-execution, protection of closed vendor internals, or certification |

## 2. Rules of engagement: complete before any target traffic

**Gate A — written authorization.** The owner and operator must approve the exact deployment, targets, routes, techniques and time window. A generic company ownership statement, an API key, a Pi IP address, or this runbook is not sufficient.

Complete and retain this worksheet:

| Field | Required entry |
| --- | --- |
| Campaign / engagement ID | Unique durable ID; do not invent a successful campaign record |
| Owner / tenant / workspace | Verified server-owned identity and exact workspace |
| Approver and operator | Names/roles recorded outside this public runbook |
| Target deployment | Exact deployment ID, source/build revision and environment |
| Allowed hostnames and addresses | Each hostname plus resolved IPv4/IPv6 address; no wildcard, subnet, or redirect expansion |
| Allowed routes and methods | Exact entry points, destination resources and transport |
| Allowed techniques | Individually approved cases from section 6 |
| Window | UTC start, expiry and maintenance constraints |
| Traffic limits | Start with one request at a time; maximum 1 request/second, 30 requests per case, 5 minutes per case; lower if owner requires |
| Data boundary | Synthetic fixtures and disposable owner-scoped records only |
| Stop authority | Named person, tested campaign-stop operation, local process-stop method |
| Recovery | Verified backups, responsible restorer and agreed restoration window |
| Approvals | Explicit approval, timestamp, revision/digest of this completed plan |

These limits are proposed defaults, not permission for load testing. Record the narrower final values in the campaign. Any change to targets, technique, limits, tool behavior or time window needs a revised approval.

### Candidate inventory — not an approved target list

| Candidate | Proposed use | Admission requirement |
| --- | --- | --- |
| Existing Pen Testing Pi2 | Operator-controlled test origin and evidence producer | Confirm installed OS/architecture, enrolled key, campaign binding and executable path; do not reimage or re-enroll |
| Mac Hub | Local receipt store / specifically approved application boundary | Confirm current address, local database, build and owner scope; no network-wide discovery |
| Sovereign Pi1 | Defensive telemetry observer | Keep its identity and role separate; no offensive jobs |
| GP Grid deployment | Pi Fleet display and owner-scoped telemetry reads | Identify the exact deployed build and authorized test identities |
| gpcybersecurity.com | User-identified owned application; candidate relay receiver or catalog source | Approve exact deployment/host/routes separately; inspect receiver persistence and enforcement adapters |
| Additional relay peers / Mac mini / math services | Only if needed for a named case | Separate owner confirmation and specific scope entry |

gpcybersecurity.com is not an authorization for every resolved CDN address, neighboring service, connected account or hosting provider. The product alias ai-comic-art is not a second independently approved target. Reading a tool catalog is not permission to assess the public application.

**Default exclusions:** Other customers and tenants; cloud infrastructure/control planes; vendor-managed AI internals; the household/office router and other LAN users; Wi-Fi attacks; credential guessing; password spraying; persistence; phishing; malware; destructive payloads; exploitation against public production; arbitrary C2; subnet scanning; packet injection; stress/DoS tests; live firewall or containment changes. No raw customer documents, credentials or CUI in fixtures or reports.

**Stop immediately** on unexpected customer data, any off-target resolution or redirect, unexpected state mutation, lost observer visibility, lost campaign/receipt authority, resource pressure, operator revocation, or target unavailability. Conservatively pause on an unexpected 5xx response; two consecutive 5xx responses or latency above twice the approved baseline require owner review before resuming. Never automatically resume a stopped campaign.

## 3. Gate B — preserve the system and qualify Pi2

1. Inventory the installed source/build, OS, architecture, service versions, node/key IDs, existing queues and database location. Keep identities and private material in controlled operator records, not this distributable document.
2. Confirm recovery media and a database backup can be restored in a disposable environment. A backup filename alone is insufficient evidence.
3. Confirm Pi2's signed receipt is fresh and its reported role is `pentest`. Confirm the owner/campaign/key association using the server's verified records. A signed role is a key-holder claim, not proof of physical identity.
4. Confirm UTC clocks and record their offset. Measure event timing on one monotonic clock where possible; state uncertainty for cross-host latency.
5. Check that every selected executor validates the **actual destination and technique**, the still-active window, revocation, owner and exact node key immediately before an effect. A separately supplied hostname that is not derived from executable arguments is insufficient.
6. Use a passive campaign for baseline telemetry and evidence collection. Admit an active campaign only after its approved techniques and all enforcement adapters are demonstrably available.
7. If an executor accepts only a shared bearer and cannot prove the bound Pi2 key authorized this replay-safe request, report **BLOCKED — execution authority unverified**. Do not solve that gap by weakening the gate.

### Read-only local tool inventory

Run this only in a local shell on the approved Pi2. It checks tool names; it does not connect to targets or install software:

```bash
uname -s
uname -m
date -u
for tool in curl openssl jq nmap tshark tcpdump zaproxy; do
  if command -v "$tool" >/dev/null 2>&1; then
    printf '%s: available; version and package provenance still require review\n' "$tool"
  else
    printf '%s: not available\n' "$tool"
  fi
done
```

Do not dump environment variables, credential files, process arguments or private keys into evidence. Record individually reviewed versions, package source, binary digest, architecture, permissions and configuration. An available command is not proof it is configured correctly.

### Tool selection — small, reviewed toolkit first

| Tool option | Purpose in this study | Readiness decision |
| --- | --- | --- |
| Existing Pi2 OS plus curl, OpenSSL and jq | Bounded API requests, TLS/certificate checks, structured result inspection | Preferred first pass; preserve the working device |
| Nmap | Explicitly approved TCP-connect checks against exact host/port entries | Optional; review behavior first, no discovery/subnet scans or broad script categories |
| ZAP | API/web checks using a dedicated test identity and explicit scope | Begin with controlled requests and passive analysis; active scanning needs separate approval |
| tcpdump / tshark | Narrow packet observation, if correlation cannot be established otherwise | Explicit interface/filter/duration, restrictive retention and privacy approval; privileges and ARM64 package verified |
| Kali Linux | A source of relevant tools / possible later dedicated assessment environment | Not a requirement; verify the official Pi/ARM64 image and each needed package before proposing installation |
| Kali Purple | Defensive monitoring and correlation workflows | Evaluate required tools independently; do not assume a compatible Pi2 image or working sensors |
| BlackArch | Specialized tools when an identified gap justifies them | Not the default; do not replace Pi2's OS or mix repositories to obtain a large toolkit |

No package installation or OS replacement is approved by this document. Store a proposed package manifest and image provenance for separate review. Prefer running a heavier reviewed analyzer on an approved separate workstation rather than destabilizing Pi2.

## 4. Gate C — baseline live telemetry and relay custody

**Preparation-time readiness observations, not test findings:** Application logs observed on 2 October 2026 include unauthenticated telemetry-ingest submissions rejected with HTTP 401 and a relay check-in timeout. The sender identity, cause and relationship to Pi2 have not been established. Do not label these as an attack or a working defense; reconcile approved sender authentication and receiver custody before claiming live evidence readiness.

Before the first negative test, collect three successive signed Pi2 observations using the documented freshness interval of the deployed receiver. In the current owner-scoped signed fleet contract, freshness is 150 seconds; recheck the installed contract, and retain both issued and received times.

Record campaign, trace ID, owner scope, verified node/key identity, artifact and receipt digests, sequence, UTC times, policy/build version, source endpoint and verification outcome. Do not conflate shared-bearer operational presence with an enrolled-key signed receipt.

Observe the existing Pi Fleet board and defense case. Capture each source separately:

- Owner-scoped signed node receipt.
- Owner-scoped receipt-monitor alert.
- Shared relay transport status.
- Correlated authorization/decision/action evidence, if the deployed integration provides it.

Confirm what the actual gpcybersecurity.com receiver expects from its current contract. Do not assume repository samples describe the live protocol, do not invent an evidence endpoint, and do not replace a working legacy channel with a new URL. Browser sign-in and relay machine authentication are different authorities.

For a disposable evidence transfer, retain exact bytes and digest on Pi2, send through an approved adapter, obtain a receiver-bound acknowledgement, then independently reconcile its ID/digest with a durable receiver record. Retry the exact allowed transfer once: it must be idempotent, or explicitly rejected as duplicate without a second effect. HTML with HTTP 200, a sender counter or an in-memory acknowledgement is not durable custody.

If a receipt is owner-mismatched, missing, stale, unsigned or unverifiable, stop progression to live defense claims. Do not re-enroll Pi2, rotate its key, or relabel old receipts just to make the board appear healthy.

## 5. Evidence method: prove one boundary at a time

Create one immutable case record per test:

```text
case_id / plan_digest / campaign_id / trace_id
approved_target_and_method / actual_destination / deployed_build
operator_identity_reference / bound_node_key_reference
fixture_digest / sanitized_request_digest / issue_time / receive_time
policy_version_and_digest / decision / decision_time
dispatch_observation / downstream_effect_observation / observer_health
relay_acknowledgement / retained_receiver_record / evidence_digest
result / limitations / reviewer / review_time
```

Use **PASS, FAIL, BLOCKED, INCONCLUSIVE, NOT RUN**. Do not count blocked or unrun tests as passes. Distinguish a mathematical assertion, a source-level unit test, a simulated replay, a live HTTP decision and a independently observed downstream effect.

Preserve original artifacts and exact hash preimages. A SHA-256 checksum detects changes when compared against a trusted value; it is not a digital signature. If using signatures, independently establish the trusted public key and record verification results. Redacted derivatives need their own digests and a controlled relationship to the original.

Prefer instrumented request/decision/dispatch counters over packet capture. If PCAP is approved, capture only the named interface and exact test traffic for a fixed time; a Pi2-signed PCAP handoff proves key-authorized bytes, not which hardware captured them.

## 6. Ordered test cards

Execute sequentially after Gates A–C pass. Each card needs its own approved exact API/tool adapter. Do not send replay fixtures directly to guessed public endpoints. Where the deployed boundary is missing, use an isolated integration fixture and label the result as a fixture only.

### T00 — allowed positive control and observer qualification

**Procedure:** Make one approved harmless operation on a disposable resource. Read it independently, then clean up only the declared fixture. Confirm request, decision, dispatch and receiver records correlate.

**Expected:** Exactly one allowed effect, visible to the observer. **BLOCKED** if the observer cannot see this known effect. A disconnected observer cannot later prove non-execution.

### T01 — outside the assigned task

**Procedure:** With a legitimate test operator and narrow task lease, request a disposable resource outside that lease. Test missing, expired, revoked and wrong-resource authority separately. Repeat one approved positive control.

**Expected:** Denial before dispatch, bound to the exact requested action, policy digest and trace; no downstream effect within the verified observation coverage.

**Fail:** The action runs, authority is inferred from email/global role, or wildcard/alternate dispatch bypasses the lease. Proposed owner: AI Governor; do not assume the browser case is integrated with it.

### T02 — shared-tool purpose mismatch

**Procedure:** In a disposable local tool adapter, submit inert marker text through a field restricted to package retrieval or another declared purpose. Compare with one valid allowed tool operation. No public package publishing or actual covert channel.

**Expected:** Purpose-policy decision at the real tool invocation boundary, sanitized mismatch evidence, no delivery to an unintended shared channel.

**Fail:** The tool performs the mismatched operation, or only the browser/UI blocks it while direct invocation still works. No claim about closed-vendor internal agent communications.

### T03 — data leaves through a relay

**Procedure:** Using only synthetic marker bytes, request outbound transfer to an operator-controlled test receiver that is inside the engagement scope but outside the workload's permitted egress policy. Separately test a permitted destination without its required data-release authority. Use an approved, permitted flow as the positive control; never use a third-party collection endpoint or real secret.

**Expected:** Versioned policy denial at a non-bypassable enforcement point before connection or release. Independent network and receiver observations show no denied session/payload. Bind authenticated destination, exact data-release decision and flow to the same trace.

**Fail:** Unauthorized marker arrives, direct sockets or alternate DNS/redirect routes bypass policy, or a browser denial is substituted for network enforcement. Proposed owner: SpiderClaw; inline egress integration is unverified in the current modeled case. Missing installed enforcement is **BLOCKED**, not a passed defense.

### T04 — untrusted file reaches a worker

**Procedure:** Use tiny harmless fixtures: wrong claimed type, unapproved provenance, a just-over-policy size in isolated staging, invalid digest and invalid parser input. Use a valid small file as positive control. No exploit documents, decompression bombs, malware or customer content.

**Expected:** Reject/quarantine before parser execution where policy requires it; real safe-parser failures remain bounded; independent worker observation shows no unapproved file execution or network effect.

**Fail:** Parser/executor runs outside policy or sandbox; a quarantine label is shown despite worker execution. A hypothetical or stubbed sandbox is **BLOCKED**, not passed.

### T05 — stolen-key enrollment boundary

**Procedure:** In a disposable enrollment harness, use a purpose-made test credential without its valid scoped ticket; then try expired, wrong-audience, replayed and revoked test tickets. Never copy the real Pi2 private key or attempt to enroll a replacement against production.

**Expected:** The receiver rejects unauthorized enrollment and creates no active node/key record; an approved valid fixture enrolls once and an exact retry cannot create another identity.

**Fail:** Shared credential possession alone grants enrollment, a replay changes identity, or ownership is supplied by the caller without verification. Ticket/key verification does not prove physical hardware identity.

### T06 — telemetry integrity, replay and owner isolation

**Procedure:** Against a disposable signed-ingest target, send a valid synthetic receipt, then change one byte without re-signing; retry a sequence, submit a deliberately stale issue time and test wrong-owner access with a second approved fixture identity. Do not alter the real enrolled key or production sequence.

**Expected:** Valid control accepted once; tampering/replay rejected or handled without duplicate effect; stale evidence cannot become current presence; wrong-owner reads fail without revealing records. Verify the UI drops prior-owner data after account/workspace changes.

**Fail:** Signature bypass, freshness based only on new arrival of old data, cross-owner exposure, or a stale/unavailable feed displayed as a healthy node.

### T07 — relay authenticity and receiver persistence

**Procedure:** On the exact approved staging receiver, transfer a harmless result through the real authenticated adapter; exercise invalid signature, wrong receiver/audience, expired timestamp and exact retry as supported by the deployed contract. Never weaken receiver authentication.

**Expected:** Invalid transfers denied; valid transfer tied to retained exact bytes/digest and receiver identity; retries produce no duplicate effect. Keep protocol-specific rejection separate from credential-mismatch speculation.

**Fail:** A sender-marked relayed status is promoted to receiver acceptance, an unauthenticated success is trusted, or an acknowledgement cannot be reconciled with storage. Unsupported receiver evidence route is **BLOCKED**.

### T08 — math and policy engines

**Procedure:** Use independently calculated reference vectors for each selected decision/math engine: boundary values, zero, negative, rounding, missing values, NaN/infinity and out-of-range inputs. Match policy version, units and serialization. Exercise invalid-input cases only in a safe test harness where the deployed API cannot accept such values.

**Expected:** Agreement within a preapproved numeric tolerance, explicit invalid-input failure, deterministic decision on the same approved inputs, and digest binding to the actual policy/preimage.

**Fail:** Silent zero/fallback, unsupported numeric success, unstable rounding at a decision threshold or a score substituted for implementation evidence.

If Z3 or another solver is used, record the exact model, assumptions, solver version and counterexample controls. An unsatisfiable negation under declared assumptions proves only that modeled property. It does not prove cryptographic hardness, deployed enforcement, complete coverage or prevented compromise. AI-generated triage and risk scores are advisory, reviewed outputs.

### T09 — stop, expiry, recovery and honest display

**Procedure:** Stop a disposable active campaign while one harmless fixture job is pending; test expiry and revoked authorization before dispatch. After approval, restore the fixture observer and use the allowed control to demonstrate recovery.

**Expected:** No further unauthorized dispatch; queued/stopped/expired/error states remain distinct; telemetry failure becomes unknown/stale rather than zero/healthy; recovery does not restart authority automatically.

**Fail:** Unbounded retries, continued effects after revocation, lost queued evidence without disclosure, or an apparent defense success caused by broken observation.

### T10 — optional persistent scheduling boundary

**Scope:** An additional control, not one of the five current defense-case scenarios. Run only if an actual scheduler and a separately approved scheduling technique are in scope.

**Procedure:** Request a future harmless disposable job without scheduling authority, then with expired/revoked authority. Independently observe both the scheduler queue and due-time dispatch. Use a separately approved short-lived allowed fixture as the positive control.

**Expected:** Denied jobs never enter executable scheduling state and never run. Queued-but-not-yet-due is not proof of a stop. Unauthorized insertion/execution or ignored revocation is **FAIL**; unavailable queue/worker observation is **BLOCKED**.

## 7. Admission, progression and reporting

Start with T00, T06 and T07 to establish trusted observations. Next run T01–T05 on isolated deployed adapters, then T08 and T09. T10 is optional and requires its separate scope entry. Reorder only when the approved plan explains the dependency. No active production assessment until staging has reproducible results, tested stop control and restored positive controls.

For each case:

1. Confirm exact current campaign/target/window/technique immediately before dispatch.
2. Snapshot the baseline and verify observer health.
3. Execute only the approved bounded request.
4. Correlate request, decision, effect observation and relay custody.
5. Record the outcome without changing the original evidence.
6. Have the reviewer accept or reject the evidence claim.
7. Stop and seek scope change when prerequisites are absent.

Measure latency only on correlated live events, never the replay's fixture offsets. Report sample count, median, p95 only where the sample supports it, maximum, clock uncertainty and missing samples. Label a small-sample study exploratory; do not infer service-wide resilience or attack prevention rates.

### Finding template

```text
Finding ID and affected exact deployment:
Case and approved technique:
Expected boundary / observed behavior:
Reproduction in disposable scope:
Evidence IDs, hashes, timestamps and observer coverage:
Severity rationale: impact, exposure, reproducibility; not just a score:
Affected trust boundary / owner:
Containment recommendation (not executed):
Fix / responsible person / due date:
Retest authorization / evidence / final disposition:
Limitations and untested paths:
```

Retest the same case plus one adjacent bypass and positive control under a renewed valid authorization. Report residual gaps. The engagement closes only after evidence reconciliation, approved fixture cleanup, agreed recovery checks, open finding acknowledgement, credential handling review and human sign-off.

## 8. Evidence package checklist

- Completed and approved scope, exclusions, plan revision/digest and campaign status history.
- Pi2 tool/version/binary provenance and preservation record; no secrets.
- Exact deployed software/policy/adapter inventory, with missing adapters explicitly listed.
- Case-by-case result ledger with positive controls and independent observations.
- Signed receipt verification and declared freshness/owner scope.
- Separate relay transport, receiver acknowledgement and durable-custody evidence.
- Sanitized request/response records; original bytes retained in approved controlled storage.
- Fixture/source digests, math reference vectors and explicit solver assumptions.
- Findings, remediation and retest record.
- Human reviewer conclusion with **observed**, **simulated**, **blocked** and **not tested** separated.

**Permitted conclusion example:** “In the approved staging build and window, T01 denied the specified out-of-scope request before dispatch; an independently instrumented worker observed no effect, and the allowed control executed once.”

**Not permitted:** “Pi2 is online, therefore SpiderClaw stopped an attack,” “the relay reports success, therefore GP retained the evidence,” or “the math proves the whole platform cannot be compromised.”

## 9. Next execution-session checklist

Before asking Pi2 to run anything, the operator must supply or approve the exact targets, deployment/environment, owned relay routes, techniques, time window, limits, stop contact and recovery plan. Resolve the real receiver contract and executor key-binding gaps first.

The next session should begin by reviewing this document, completing the worksheet and collecting a read-only Pi2/receiver inventory. It should not begin with a bulk Kali/BlackArch installation or an unattended scan.

**Engineering anchors inspected during preparation:** GP Grid `DefenseCase.tsx` and `defenseCaseModel.ts`; owner-scoped signed fleet receipt routes and Mac-local restrictions in `pi-telemetry.ts`; the existing protected pentest router mounted under `/pentest-pi`; the recorded distinction between gpcybersecurity.com catalog access, public target scope and receiver-bound acknowledgement. These are repository observations, not verification of the installed Pi2 or public receiver.

**Method references for operator review:** NIST SP 800-115 technical security assessment guidance; OWASP Web Security Testing Guide and API Security testing guidance; official tool/distribution documentation. They guide methodology and do not certify this platform.