# Guardian Posse SIEM assessment evidence

Confidential — under NDA. Source and isolated-fixture evidence only. **Live readiness not established.** This schedule supports RFQ Q6, Annex A GP-TTP-01/02/04/05/06 and schedules B2–B3; it does not authorize testing or certify a requirement.

## Coverage and ownership

Accountable functions below are proposed; the assessment owner must confirm named custodians, authorized reviewers and escalation coverage before live readback. Scope is GP-managed systems only, not BFS or provider infrastructure.

| Event class | Source and environment | Accountable function | Coverage or gap | Clock / retention / routing |
| --- | --- | --- | --- | --- |
| Authentication and session outcomes | Hosted identity provider, API session gates | Identity owner | Bridge classifies audit rows if written; neither the formatter nor a navigation row proves sign-in, MFA, revocation or inactivity coverage. Obtain provider and service evidence separately. | Provider clocks and audit database UTC; retention and routing not witnessed. |
| Access denials | Hosted API, isolated Composer, native Hub authorization | Application owner | 401/403 rows format as access denials, not threats. Fixture exercises SIEM read authorization, not production denial-event capture or all protected routes. Composer custody is separate. | Store clock per environment; no cross-store correlation without verified reference. |
| Administrative changes and deployment decisions | Hosted CM and Sovereign Package provider audit producers | Release/configuration owner | Source writers identified. No deployed release-to-approval correlation or collector reconciliation proven. | Database write time, not rollout time; retain review and deployment records separately. |
| Relay admission and delivery | Hosted relay callback audit producer and separate sender/receiver records | Relay operations owner | Admission decisions have a source writer. Admission, transmission and receiver persistence are separate; current live receiver coverage not verified. | Correlate approved opaque references across UTC records; no alert or retention attestation. |
| Owner and tenant actions | Hosted project/governance stores and dedicated pilot store | Workspace evidence owner | No trusted tenant join in the global admin bridge; no tenant access granted. Validate each owner-bound source and its permitted projection separately. | Source write/observation clocks and retention per store; no automatic export from this review. |
| Approved Hub and Pi observations | Native Hub local logs, signed node evidence, separate log-aggregation store | Installation owner and node custodians | Native coverage not witnessed. Log-aggregation machine ingest is not proof of hardware identity or owner binding. Offline metadata log is not a live SIEM adapter. | Preserve source observation and receive times; verify skew, local custody and alert route on approved installed devices. |

## Isolated evidence and confirmed gap

Validation on 22 Nov 2026: **46 passed across three suites** (`siem.postgres.test.ts`, `siem.isolation.test.ts`, `siemBridge.test.ts`) in the disposable database runner; API typecheck passed.

- The existing bridge reads recent `audit_logs` rows through an administrator-only endpoint; it is neither a complete window export nor a verified audit chain. A missing row in this result is not proof that an event did not occur. The preview can be synthetic.
- The previous collector projection included actor email, IP and raw request path. The sanitized outbound projection omits those values, user agent, metadata and unrestricted event/method text in both JSON and CEF. It adds a source-local `audit:<row ID>` reference shared with protected readback. Scope this reference by the separately verified installation/collector binding. It is not globally unique, a trusted inter-system correlation ID, or a signature.
- `siem.postgres.test.ts` uses the navigation producer and a disposable socket-only PostgreSQL database with identity preflight. A separate request reads the committed row through the production SIEM routes with fixture authorization. The intercepted collector confirms matching JSON and CEF references, omission of private fixture values, HTTP-accepted-but-unverified and rejected outcomes. No external receiver, live account or physical device is contacted.
- The route-isolation and delivery tests separately cover denied retrieval, unapproved receivers, source failures, empty exports, unknown transport outcomes, and partial HTTP responses. A collector HTTP acknowledgement is not durable storage, per-event acceptance, alert delivery or a human acknowledgement.
- Native log-aggregation age buckets and archive table configuration do not verify retention duration or immutable external custody. GP's **one-year minimum** is an organization-selected requirement to verify, not a universal CMMC rule. No expiry or retention setting was changed.

## Live evidence still required

| NIST SP 800-171 Rev. 2 / 800-171A objective area | Witness and retain |
| --- | --- |
| 3.3.1 — define event types and retention, create and retain required records | Approved event/owner register; source samples per environment; effective retention controls, oldest available evidence and a recoverable archive sample. Include backups, collector and native stores. |
| 3.3.2 — trace actions to individual users | Authorized source-side account-to-action readback; correlate by scoped reference. Keep identity out of shareable and collector evidence. |
| 3.3.4 — alert on audit logging failure | Approved failure fixture in each assessed path; retained failure record and delivery evidence to a named role, followed by acknowledgement and recovery. A rejected export alone does not prove paging. |
| 3.3.5 — correlate review, analysis and reporting | For each approved event retain source UTC, collection UTC, clock/skew basis, scoped reference, independently matched collector record, and reviewer disposition. Timestamp proximity alone is not a join. |
| 3.3.8 / 3.3.9 — protect audit information and restrict audit management | Evidence for authorized/rejected roles, privileged write boundaries, access review and independently verified archive/export integrity. Report checksums, signatures and custody separately. |
| 3.4.3 — track, review, approve or disapprove and log changes | Match selected change tickets and dispositions to retained source and deployment records. |

Before any live exercise, obtain written approval naming the source, GP owner, exact environment, event classes, reviewer, collector destination, custody rules, window and emergency stop contact. Store only sanitized case ID, build, scope, source/export references, clock basis, outcome and reviewer disposition in the assessment packet. Keep originals under approved custody. No automatic native forwarding is authorized.
