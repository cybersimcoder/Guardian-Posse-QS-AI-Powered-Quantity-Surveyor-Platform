# GP Grid Pi2 — First Live Engagement
## Target register, window and live-evidence admission

**Status: DRAFT / BLOCKED FOR ACTIVE EXECUTION.**

**Baseline scope update:** The user confirmed the proposed Hub interface and reported tested checkpoint restoration. A three-request, non-mutating HTTP baseline is prepared for operator execution on Pi2. Full defense testing remains blocked; no live observations have been collected by this preparation.

This scope records the administrator's requested engagement. It does not represent a server-created active campaign, an executed test or a validated live tracking connection.

## 1. Recorded window and authority

- Requested date: 2 October 2026.
- Timezone assumption: America/New_York, consistent with the project timezone; daylight saving offset on this date is UTC minus four hours.
- Start: **10:50 a.m. EDT / 2026-10-02T14:50:00Z**.
- End: **11:50 a.m. EDT / 2026-10-02T15:50:00Z**.
- Duration: 60 minutes.
- Authorizing role supplied by the user: **admin**.
- Server-verified authorizer, owner scope and Pi2 campaign/key binding: pending.
- At the preparation-time clock check, 14:52 UTC, the requested window had started. Starting a window is not starting a job. Readiness work consumes the window; it does not extend it. If readiness is not complete before expiry, obtain a new explicit window.

## 2. Exact address register

These addresses were supplied earlier. They are not being rediscovered or treated as currently reachable from the workspace.

| Address / identity | Engagement role | Interface status |
| --- | --- | --- |
| 192.168.68.62 / pi2-pentesting | Existing Pen Testing Pi2; intended test origin and signed evidence producer | Existing operator execution path, enrolled key, owner and stop capability need validation; no inbound port scan is authorized by the origin role |
| 192.168.68.54 / Mac Hub | Software-boundary target and receipt observer | User confirmed HTTP/TCP 8080 and GET `/health` for baseline. Other routes/methods are not confirmed |
| 192.168.68.61 / Sovereign Pi1 | Defensive telemetry observer only | Not an active test target; preserve its existing identity and role |
| 192.168.68.59 / Mac mini | Observer only if needed and approved | Not an active test target; no probing or installed changes |
| gpcybersecurity.com | Proposed owned relay/application receiver | HTTPS/TCP 443 is a candidate interface; exact deployed relay routes, methods and protocol need confirmation |

No /24 subnet, wildcard hostname, adjacent service, public CDN/IP scan, other tenant or hosting control plane is in scope. Do not infer target permission from a relay connection or tool catalog.

Deployment metadata identifies this workspace's current published primary URL as `https://kojieai.com` with a successful published build. That is metadata, not a health test, Pi2 evidence, a proof that the workspace changes were published, or an expansion of this engagement's target list. The gpcybersecurity.com receiver must be qualified independently.

## 3. Requested technique families

The user selected all four families:

1. Signed telemetry, freshness and owner isolation.
2. Relay authentication, replay and retained evidence.
3. All five defense-case boundaries using harmless test inputs.
4. Bounded API, TLS and explicitly listed port checks.

The parent runbook supplies T00–T09 and optional T10. Optional scheduling T10 needs a separate scheduling scope entry; selecting the five existing cases does not authorize it automatically.

Map each family to the executor's actual supported technique identifier before creating a campaign. Do not place informal family labels into the server's execution allowlist and assume they match commands.

Proposed ceilings remain one request at a time, at most one request/second, 30 requests per case and five minutes per case. The approved exact list must define narrower routes/ports as necessary. No broad scanner presets, unreviewed scripts, exploit payloads, brute force, production credential replay, load testing, OS replacement or tool installation.

## 4. Live tracking — required real sources

Use the actual owner-scoped signed Pi2 receipts and receipt-monitor reads already surfaced by GP Grid's Pi Fleet / defense case. Track relay transport separately from receiver custody and the synthetic browser replay.

Each live case must correlate:

```text
UTC timestamp and monotonic timing source
campaign / case / trace / approved plan digest
verified owner and Pi2 key reference
actual target, route, technique and build
requested -> authorized -> dispatched -> observed
decision and downstream effect evidence
receiver acknowledgement -> retained receiver record
evidence digest -> independent review
```

A lifecycle label is supported only by its corresponding observed event. When the source is missing, stale or unverified, record UNKNOWN, BLOCKED or NOT RUN. An HTTP 200, sender counter, shared-bearer presence or browser replay cannot fill the missing stages.

Current case execution ledger: **all cases NOT RUN; no campaign created by this preparation; no authenticated Pi2 observations collected by this preparation**. The proposed tracking contract is not itself a live dashboard or verified event feed.

The workspace cannot directly access this private LAN. Real Pi2 evidence must come through a verified installed reporting/execution path or operator-run local checks. Never manufacture owner identity, telemetry or server approvals to substitute for that access.

## 5. Stop and recovery gap

Repository review found the campaign stop operation at `POST /api/pentest-pi/campaigns/:campaignId/stop`. It revokes pending commands but expressly reports that already polled or executing commands are **not revoked or proven stopped**.

Consequently an API stop acknowledgement is not a full kill switch. Before active tests, the operator must:

- Identify the real Pi2 execution supervisor and local process-stop method.
- Demonstrate stopping a harmless fixture job and independently observe termination.
- Verify campaign expiry/revocation immediately before effects.
- Confirm that no retry, detached child or delayed worker survives the stop.
- Establish a tested recovery procedure for any mutable fixture/database.

The user subsequently identified “supervisor used for tests and actions,” without its executable/service name or stop procedure, and reported tested restoration by returning to a previous checkpoint. Record restoration as operator-attested, not independently verified target recovery. The exact supervisor/local stop and its coverage remain admission gaps; do not choose an unverified `systemctl`, process name or service to kill.

Replit's documented checkpoint rollback restores project state, with optional database restoration; published production database recovery uses a separate restore process. That does not establish recovery of the physical Mac/Pi filesystem, native database or running jobs. Reference: https://docs.replit.com/features/version-control/checkpoints-and-rollbacks .

Until those gates pass, progression is limited to separately approved non-mutating baseline observations. Even baseline collection needs confirmed target interfaces and authorized source access; it is not permission to capture other users' packets.

## 6. Decision before dispatch

Active execution is admitted only when:

1. Installed Hub port and exact allowed relay/application routes are confirmed.
2. The verified operator can execute and stop jobs on the existing Pi2.
3. Appropriate restoration has been tested.
4. The owner-bound signed receipt baseline and durable relay custody work.
5. Every requested executor checks the actual destination, technique, window, revocation and replay-safe request from the exact enrolled Pi2 key.
6. The server records the approved campaign under the verified authorizer.
7. Current UTC time is within the requested window.

If any condition fails, record the reason and do not dispatch. Do not fix missing live evidence by re-enrolling nodes, rotating keys, adopting historical receipts or disabling authentication.

## 7. Operator-run live HTTP baseline

The reviewed helper is `scripts/pi-telemetry/pi2-live-baseline.py`. Copy this standalone diagnostic file to Pi2 through the operator's existing approved access; do not update the Hub installation or alter Pi2's supervisor to run it.

It requires Python 3 and the existing Linux `ip` command. Missing prerequisites stop the check; do not install anything automatically.

Run on the existing Pi2 only, within the approved window:

```bash
(set -C; python3 pi2-live-baseline.py --acknowledge-scope > pi2-live-baseline.jsonl)
```

The shell's no-clobber flag refuses an existing report filename. Choose a new output filename if that report already exists, to preserve previous evidence. While it runs, a second local terminal can view actual events:

```bash
tail -f pi2-live-baseline.jsonl
```

The helper checks the Pi2 source address, binds outbound traffic to `192.168.68.62`, and makes at most three GET requests to the confirmed Hub `/health`, ten seconds apart. Each probe has a five-second maximum budget bounded by the remaining window. It uses no credentials or environment proxies, follows no redirects, retains no response-body text, and pauses on any failure, non-200 response or non-JSON object.

Stop this foreground helper with Ctrl+C. This only stops this diagnostic helper; it is not a verified stop for the platform's native test/action supervisor. At 11:50 a.m. EDT it refuses further requests; after expiry it refuses to start. An independent monotonic budget prevents a wall-clock rollback from extending its run.

Each JSONL event contains real UTC observation time, sample number, status, response size/digest and measured request duration. Signature, relay custody and defense enforcement remain explicitly NOT_CHECKED. Do not turn BASELINE_COMPLETE into a claim that the five defenses passed.

Return this credential-free JSONL to reconcile live HTTP observations with the separately signed Pi Fleet receipts. Until it is run on Pi2 and the records are received, this preparation has **no live baseline results**.