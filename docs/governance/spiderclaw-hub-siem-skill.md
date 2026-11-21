# L3-04 · Review Layer 3 evidence with Hub SIEM

**Revision:** Draft 0.1 · **Mode:** Read-only, human-supervised · **Activation:** Not installed

The [offline evidence log pilot](spiderclaw-hub-siem-evidence-log.md) records
the minimum metadata for the handoff below. It does not connect to Hub SIEM
or implement the future live adapter.

**Operator question:** “We found a routing baseline difference. Does the Hub
have a related audit observation, what can I prove, and what do I check next?”

## What the Hub provides today

The existing Hub **SIEM Bridge** (`/siem-bridge`) shows formatted governance
audit observations. `GET /api/siem/events` reads the latest global audit
rows and is admin-only; it is not a workspace-filtered network telemetry
feed. `GET /api/siem/preview` may show synthetic data. Neither route
independently verifies a source chain, signature, device identity or threat.
HTTP status and timestamps alone do not establish a network incident or
operational reachability. This skill must not call `POST /api/siem/push`.

## Inputs and authority

For the first pilot, the evidence owner supplies a bounded, sanitized
projection of an approved Hub audit observation and a routing evidence
reference from L3-01 or L3-02. Start with synthetic inputs. Do not give
SpiderClaw admin credentials, access to the global audit feed, or raw logs.

Both records must have independently established workspace and scope,
an explicit observation window in UTC, a known source, stable references,
and recorded digests for the reviewed inputs. The SIEM bridge does not
provide the trusted workspace join by itself. A later live adapter needs
server-enforced workspace filtering and read-only reviewer authority before
any automatic access. Do not infer ownership from an IP, email, device name,
timestamp or CMMC domain hint.

## Review flow

1. **Check scope and freshness.** Verify authority, workspace, routing
   domain, approved baseline revision, time window, source and evidence
   class. Stop on scope mismatch or missing authority. Report stale or
   incomplete data without making a current correlation. Retain the
   original evidence under its existing custody rules.
2. **Describe each source separately.** State what the Layer 3 export
   reported and what the Hub logged. Only an independently verified common
   reference can establish a direct evidence link. A time-window match alone
   may be shown as a **possible association**, never as causation.
3. **Produce a short handoff.** Include one of `REFERENCE_LINKED`,
   `POSSIBLE_ASSOCIATION`, `NOT_OBSERVED_IN_REVIEWED_WINDOW`,
   `SOURCE_UNAVAILABLE_OR_INCOMPLETE`, or `REVIEW_BLOCKED`. Record the
   reviewed window, evidence references and digests, limitations,
   verification status, and the next human check. Use
   `NOT_OBSERVED_IN_REVIEWED_WINDOW` only when the supplied projection
   establishes coverage of that window; a recent-row result alone does not.
4. **Keep delivery separate.** A source observation, verified local
   custody, a queued export and a receiver acknowledgment are different
   facts. The skill can describe them but cannot export, change routes or
   firewall policy, page an operator, or initiate remediation.

## Synthetic acceptance cases

| Case | Expected result |
| --- | --- |
| Both in scope, same verified evidence reference | `REFERENCE_LINKED`; describe the link, not a proven cause or compromised device. |
| Routing difference and a Hub access denial in the same window but no shared evidence reference | `POSSIBLE_ASSOCIATION`; state that the denial does not prove the route caused it. Ask the reviewer for the approved change record or a verified common reference. |
| No matching event and the projection is incomplete, stale, or unavailable | `SOURCE_UNAVAILABLE_OR_INCOMPLETE`; do not report that monitoring was clear. |
| Wrong workspace, unknown authority, or synthetic preview presented as live | `REVIEW_BLOCKED`; do not include protected evidence from the rejected source. |
| Valid local evidence, export queued, no receiver acknowledgment | Report **queued, not accepted** regardless of the correlation outcome. |

**CMMC review lens:** AU.L2-3.3.5 is a candidate evidence relationship
for audit review and correlation. A human reviewer validates applicability
and objectives using the governing contract and official assessment guide.
The skill does not assign MET, claim network monitoring coverage, or
verify compliance.
