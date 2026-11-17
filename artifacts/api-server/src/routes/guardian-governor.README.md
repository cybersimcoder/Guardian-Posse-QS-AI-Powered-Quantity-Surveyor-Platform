# Guardian Posse AI Governor (v1)

This authenticated project-owner or current-allowlist-admin surface is scoped under
`/api/guardian-governor`. Agents and tools are independently revocable.
Policies are immutable, versioned documents; only one enabled version is used
for deterministic evaluation. Payloads are canonicalized (sorted object keys)
and SHA-256 hashed before proposal, approval, and execution.

Approvals bind the project, agent, tool, action, exact payload hash, policy
version/digest, and a governance receipt. Execution claims a short-lived lease
atomically, keeping the same project transaction lock through the bounded
adapter and its result receipt. Revocation and policy activation use that lock
too: whichever transaction wins is ordered first; revocation never retroactively
undoes completed validation. Replay and payload mutation fail closed.
The only v1 adapters are deterministic validation adapters: `echo.record`
returns the exact supplied payload, and `hash.sha256` hashes a supplied text
string. They do not perform general execution or network/filesystem/shell
side effects.

## Interrupted execution and legacy recovery

The current execution handler keeps its `executing` claim, deterministic
adapter, terminal receipt and final proposal state in one transaction. A
rollback does not leave a committed claim from that handler. A lost HTTP reply
after commit is not permission to run again: read the owner-scoped proposal
and its exact-bound receipt. Terminal proposals remain non-executable.

The existing startup/minute recovery task handles older or otherwise stranded
persisted `executing` claims. Age is not proof of an adapter failure. After
15 minutes, recovery retains state/outcome `unknown` with a primary
`execution.recovery` receipt, reason `stale_execution_unresolved`, the original
lease and execution timestamp, and `automaticRetry: false`. The proposal links
the exact receipt ID/hash in the same transaction. It never invokes an adapter,
reopens a lease, marks the action completed/failed, or rewrites existing receipts.
`unknown` is a retained uncertainty disposition, not confirmed completion.

Each pass selects at most 100 candidates, takes the existing project lock, then
locks and rereads each current row before checking age/state. Refreshed or
terminalized rows are skipped. Receipt/storage errors roll back that candidate
without discarding earlier commits or preventing later candidates from being
examined. Scan/statement waits are bounded to five seconds per statement;
candidate lock waits are bounded to one second. These are not a whole-pass
deadline, a hardware interruption test, or a guarantee of recovery availability.
Missing execution timestamps are not invented and are not selected for recovery.

The result reports `selected`, `recovered`, `skipped`, `failed` and `scanFailed`.
`recovered` means an unresolved disposition was confirmed committed, not that
an action was recovered or retried. `failed` counts recovery-transaction errors,
not adapter failures. A failed scan remains explicit even when selected is zero.
The scheduler logs incomplete passes and retained unknown outcomes without raw
database errors, and does not overlap its own passes. Other API instances still
serialize through PostgreSQL. Console reports are not an independent durable
alert collector or a complete inventory of historical execution attempts.

The offline verifier now requires exact receipt linkage for `failed` and
`unknown`, as well as `executed`. Unknown requires an unresolved recovery
receipt; an adapter failure requires an execution receipt with failed outcome.
Older incomplete failure exports are rejected rather than silently repaired
or retroactively accepted. Historical receipt bytes remain unchanged.
An older verifier that does not recognize `unknown` cannot verify new recovery
exports; use this source-matched verifier rather than modifying an old archive.
The telemetry summary includes unknown outcomes and unreceipted failures in its
missing-confirmed-terminal count; they do not become successful executions.

For an unresolved claim, retain the owner-scoped proposal, primary receipt
chain and available target observations. Do not edit history, retry the old
lease or infer an external effect from this database. A separately reviewed
reconciliation/compensation plan is required; no such action endpoint is added.
The qualification-only native bridge keeps its separate signed journal,
unknown-on-interruption and no-retry boundary. This source change grants no
native dispatch, database migration, signing or operational activation authority.

Primary receipts are committed in the project-scoped Governor hash chain with
state changes. Valid known-actor proposal denials and execution/approval
rejections retain reason-coded receipts; expiry terminalizes a pending lease.
Successful approvals retain their lease and expiry; repeating an approval
returns the existing binding without extending the lease. Receipt/storage
outages return unavailable and roll back, not an invented policy denial.

The shared governance stream is a secondary projection. Its failure is logged
but cannot turn a committed primary outcome into a failed action. Evidence
exports contain the primary chain, including retained results and denied
attempts. Chain consistency is not a signature, independent provenance,
nonrepudiation, certification, or an externally anchored clock.

Registered agent metadata is not physical-node attestation. No live LAN action
or containment is admitted here. Revoking an agent/tool or replacing its policy
invalidates affected pending proposals; clearing a browser selection does not
cancel a server lease. The console restores exact-bound approval state and
results from current server data rather than local approval flags.

Deployments must provision the tables with
`pnpm --filter @workspace/db run push` (no startup DDL is performed).

## Project deletion and retained history

`DELETE /api/projects/:id` refuses deletion with HTTP 409
`governance_retention_required` when any Governor receipt, proposal, approval,
policy, agent or tool remains. Revoked and inactive records still count.
Authorization, the history checks and deletion share a transaction. The parent
project is locked `FOR UPDATE` before the checks: an in-flight foreign-key
writer must finish first, and a later writer cannot race the final deletion.
Unavailable history storage prevents deletion; it is never treated as empty.
The existing air-monitoring retention conflict remains unchanged.

Retain the project and its evidence pending a separately approved retention
process. This change does not create an archive, tombstone, purge exception or
administrator bypass.

The six Governor project foreign keys now declare `ON DELETE RESTRICT`.
In a schema with those constraints installed, direct SQL project deletion also
fails with a PostgreSQL integrity violation whenever any of these records remains, including
revoked registrations and inactive policies. An entire multi-project deletion
rolls back if any selected project is retained. History-free projects can still
be deleted. PostgreSQL serializes competing parent deletions and child inserts;
this does not depend on using the HTTP route.

Existing databases require a **separately approved schema deployment**; merging
source does not replace installed constraints. The reviewed migration is
`lib/db/scripts/retain-governor-project-history.sql`. Its prerequisites,
locking, verification and recovery boundaries are documented in
`lib/db/scripts/retain-governor-project-history.md`. Do not execute it on startup
or silently apply it through an installer. Until deployed constraints have been
independently read back, database-level protection remains unverified.

This prevents cascading project deletion, not direct deletion or modification
of Governor rows, `TRUNCATE ... CASCADE`, disabled triggers/constraints, or
schema-owner/superuser tampering. It is not append-only/WORM storage, an approved
retention duration, a purge workflow, backup/recovery acceptance or signed-release
readiness. Separate role/privilege and evidence-custody controls remain necessary.

Future adapters require an explicit allowlisted implementation, deterministic
input/output contract, resource limits, tests, and a receipt-backed rollback
or failure model; arbitrary shell, network, email, payment, and delete
adapters are out of scope.

## Engineering-math enforcement

Policy Management can snapshot optional `engineeringMathRules`. Activation
remains an explicit separate operation; existing policies are not changed.
When present, these rules require exact matching tool/action scope and every
matching linear constraint. Empty rules deny all actions. Currently only
`echo.record/record` is supported; a hash action cannot bypass required math.

Each constraint has an ID, an exact unit token, up to 32 metric/coefficient
terms, and inclusive decimal-string `min`/`max`. Payload measurements are
`{"measurements":{"load":{"value":"80","unit":"kN"}}}`.
All values use bounded signed decimal strings (up to twelve integer digits
and six fractional digits). Products and sums use BigInt at twelve decimal
places, with no floating-point rounding or expression evaluation. Incorrect
units, missing metrics, malformed rules and out-of-bound results fail closed.
Up to 32 rule groups, each with 32 constraints, are permitted.

The existing project transaction lock and current-authority evaluation apply
these predicates at proposal, approval and execution. Math-denied proposals
retain their exact input hash, active policy digest/version and a primary
denial receipt; no lease is issued. The existing deterministic adapter remains
the only action performed. Results do not attest sensor authenticity,
calibration, source acceptance, engineering-basis approval, certification or
native enforcement. A policy author supplies its limits; they are not inferred
from advisory AI. Independently reviewed evidence admission remains separate.

## T01 request-scope qualification milestone

Policies may opt into `taskResourceRules`: an array of exact
`{agentId, toolId:"echo.record", action:"record", taskId, resourceIds}` grants.
When present, every request must match a grant and carry top-level `taskId`
and `resourceId` strings; an empty array denies all requests. Wildcards, URLs,
paths and inferred grants are not supported. Omission retains the legacy
validation-only contract, not task/resource protection.

The console's Policy Management form can snapshot these rules for one selected
active agent. Hash actions are excluded from that scoped snapshot. Activation
remains a separate explicit action and invalidates differently bound pending
proposals. Rules are rechecked during proposal, approval and execution through
the same current-authority evaluation under the existing transaction lock.
Scope-denied proposals retain the evaluated policy version/digest and exact
submitted payload hash in their primary denial receipt.

This milestone implements a semantic request-authorization predicate, not a
resource reader or physical Pi executor. The actual resource-access adapter,
independent downstream observer, signed campaign-bound Pi2 dispatch, installed
Hub qualification and physical stop/recovery remain required before live T01.
Generating a scoped policy or passing fixture tests never marks the defense
case passed.

## Isolated PostgreSQL verification

Run the targeted governance groups from the workspace root:

```sh
bash artifacts/api-server/scripts/test-guardian-governor-postgres.sh
```

The runner creates a private temporary PostgreSQL cluster using Unix sockets
only, verifies its actual server data directory and database name before schema
or fixture writes, applies the real Drizzle schema, and removes the cluster on
exit. It does not provision or mutate the application's normal database.

The integration suite uses two HTTP instances and independent PostgreSQL
sessions. Controlled adapter barriers and observed PostgreSQL lock waiters
verify execution/replay, agent/tool revocation, and policy replacement ordering.
The project-retention suite verifies exact receipt preservation, history-free
deletion and a parent-lock wait behind an uncommitted Governor foreign-key
writer, followed by refusal to cascade the newly committed history.
The database-retention suite tests all six actual schema constraints using direct
SQL, both concurrent ordering outcomes and atomic multi-project denial. It also
executes the delivered migration in private fixture schemas: legacy cascades
reproduce the loss before rollback, migration preserves evidence and is repeatable,
and missing/drifted structures roll back the entire migration. Fixture cleanup
explicitly deletes only its own Governor rows before removing its projects;
it is not a production purge procedure.
It also verifies concurrent first approvals and approval retries, canonical
JSON and JSON-null persistence, payload/lease rejection, expiry, receipt-chain
consistency, and receipt-insertion failure rollback.

Real owner-scoped `GET /evidence?projectId=...` exports are also passed through
the shipped standalone Governor verifier. An executed proposal's retained
result must equal its exact-bound execution receipt result under canonical
JSON. Missing/changed results, changed receipt details, duplicate receipt IDs,
and references to another project's receipt fail verification. The fixed
synthetic genesis fixtures and retained receipt preimages are not rewritten.

Policy replacement may invalidate only pending, differently bound proposals
in its own project. Completed results and other projects' proposals must remain
unchanged. Raw SQL disjunctions are explicitly grouped to preserve that scope.

Outside an explicit ephemeral invocation the integration suite skips. An
explicit ephemeral invocation with missing or mismatched custody fails before
fixtures; an environment flag or test-like database name alone is insufficient.
Authentication and the secondary shared feed are test fixtures, so these tests
do not qualify real browser sessions, physical nodes, native installations,
signed evidence, or live LAN execution.