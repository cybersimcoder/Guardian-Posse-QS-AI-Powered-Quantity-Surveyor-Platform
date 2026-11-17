# Governance baseline reconciliation

## Scope

This workspace incorporates the governance-related source repairs from
canonical Guardian Posse QS PRs 97–108, inspected at canonical master
`c0bfabfaab8865382bfd4c0983c6c44e50f1a68e`.
The follow-on PR 109 inspector and its actual HTTP/PostgreSQL projection test
were reviewed at canonical master
`c4133194dfec1d3bc4731a140e725a1c2f37a6db`; see
`CM_ATTEMPT_EVIDENCE_INSPECTION.md` for its key-free, unauthenticated boundary
and separately reconciled capture-failure warning custody.
This is scoped integration, not a claim that the two repositories or their
complete trees are identical. The XML dependency and native packaging changes
from PRs 95–96 are outside this governance-only reconciliation.

Existing cloud-local authentication, native codec dispatch, account/device
audit attribution and native log coverage were preserved through three-way
source comparison rather than overwritten with canonical files.

## Integrated behavior

- Project deletion holds the parent row lock and refuses deletion when any of
  the six Governor history families exists. Source foreign keys use RESTRICT.
- CM business writes and their primary governance phases commit or roll back
  in the same transaction. Operation identifiers remain actor/project scoped.
- CM request admission captures attempts independently; denied and confirmed
  rollback outcomes remain distinct from unconfirmed outcomes. Lost terminal
  capture does not rewrite a committed primary outcome.
- The records interface uses authenticated project reads and retains an
  operation key for explicit reconciliation instead of automatic mutation retry.
- Collector observation includes interrupted responses, bounded admission
  capacity, opt-in durable delivery/replay and opt-in local warning custody.
- Stale Governor executions retain an unknown outcome, not invented failure,
  success or permission to repeat an effect.
- Governor evidence export uses one read-only repeatable-read snapshot.

## Administrator revocation

CM checks current administrator authority both at project admission and again
inside the mutation transaction. A true administrator claim in an old session
does not bypass ownership once the account is no longer in the current
administrator allowlist. The signed session may remain valid for the user's
own project; this fix is privilege revocation, not a global logout.

Project-owner email comparison is normalized. The separately pinned native
installation owner retains its own verified token, loopback restriction and
current active-account/role checks. Installation-operator access is not promoted
to administrator or human identity. No cloud/local ownership join was added.

## Audit compatibility

The transaction-bound audit helper retains the workspace's acknowledged
`id` and integrity result. Interrupted HTTP observations preserve null status
and partial disposition. New API observations use the v3 receipt preimage while
historical v1/v2 evidence remains unchanged and verifiable.

The optional journal retains the server-classified actor through JSONB and
replay. User-agent content is not collected by the HTTP collector. Existing
one-year retention policy metadata and direct-socket correlation semantics
remain descriptions of policy/evidence, not proof of enforced retention,
attested time, human identity or full traffic coverage.

## Installation boundary

No live database schema, installed Google VM, Mac/Pi service, account, network
rule, immutable release or public deployment was changed by this integration.

For existing installations:

1. Review and approve the target-specific schema/recovery change separately.
2. Inspect the six Governor foreign keys before considering
   `lib/db/scripts/retain-governor-project-history.sql`.
3. Follow `lib/db/scripts/create-api-operation-journal.md` for the journal,
   including its nullable actor column. Existing older journal schemas require
   separate additive reconciliation, never a broad automatic schema push.
4. Keep journal and private warning-spool opt-ins disabled until the actual
   storage, least privileges, cleanup and operator custody are qualified.
5. Build/sign/review any successor release from its exact reconciled source.
   Source tests do not establish on-target acceptance or change earlier
   installation and recovery results.
