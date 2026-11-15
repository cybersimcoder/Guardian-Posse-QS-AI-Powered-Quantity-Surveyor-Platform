# Enrollment qualification fixtures — not an enrollment implementation

These are deliberately disconnected, synthetic-only prototypes for the proposed
[owner-authorized enrollment design](../../../deploy/google-cloud/PILOT_OWNER_AUTHORIZED_ENROLLMENT_DESIGN.md).
They are not imported by the API or an installer, cannot open cloud setup, and
do not establish an owner trust anchor or target authorization.

The local checks completed with **27 approval-validator tests and 10 PostgreSQL
model tests passing**, with no skips. The disposable cluster stopped and was
removed after the run. No pilot, development-application or production database
was used.

## Run locally

```bash
node --test scripts/cloud/enrollment-fixtures/approval-validator.test.mjs
python3 scripts/cloud/enrollment-fixtures/transaction-model.test.py
```

The database fixture requires the already-built PostgreSQL **15.18** tools at
`generated-artifacts/catalog-qualification/runtime/bin`. If they are absent it
fails explicitly. It does not install packages or connect to an existing
database. This version differs from the operator-reported target **15.20**:
these tests are not exact-target-version acceptance.

## Approval validator

The fixture protocol fixes a domain prefix, strict canonical wire representation,
safe integer rules and a bounded ten-minute validity window. Its tests use only
ephemeral fixture keys, synthetic `.test` subjects and a fixture project/database.
There are no real owner or publisher credentials.

Requiring the whole envelope's wire representation to match canonical JSON
rejects duplicate keys, whitespace variations, alternate number forms and
unknown fields before any signature can authorize a result. Separate prepare
and finalization purposes bind to the expected installation/release/database,
human/role, challenge, checkpoint and original preparation receipt.
The externally supplied key registry and clock are **simulated trusted inputs**,
not discovered or admitted authorities.

Successful results explicitly carry `productionAuthority: false`. Canonical
encoding and algorithm choices here are fixture contracts, not adoption of a
production owner-approval format.

## PostgreSQL transaction model

The runner starts a new non-root, private Unix-socket-only cluster under a
random temporary directory, rejects TCP, verifies its actual data directory,
database and version before writes, and uses a clean environment with no
workspace database URL or stored password/startup files. Its model tables are
in a dedicated schema in that cluster's `postgres` database; they are not the
platform-user schema. Cleanup stops the owned server before deleting it and
retains files if stop fails.

Schema creation uses only this throwaway cluster's bootstrap administrator.
A non-superuser fixture enrollment role may execute two narrowly granted
`SECURITY DEFINER` model functions. The fixture runtime role cannot execute
them, insert users or change the seal. These are limited model privileges,
not a qualified mapping of the real platform's application/migration roles.

The model demonstrates:

- serialized distinct approvals and idempotent same-approval retries;
- account insertion, pending state and receipt/outbox in one transaction;
- an inactive account until a modeled acknowledgement is supplied;
- pre-commit exception rollback and retry after a deliberately discarded reply;
- conflict rejection, sealed state after account-row removal, and NULL denial;
- disagreement between a logically restored old database and a simulated
  independent checkpoint.

The SQL functions do **not** verify owner signatures, targets or time. They
assume validation has already happened and model only transaction boundaries.
No end-to-end owner-approved account admission follows from these separate
test suites. A hash-shaped acknowledgement is test input, not a signed owner
acknowledgement.

## Explicitly not established

No real helper, peer-auth identity mapping, owner-key provisioning, persistent
outside-VM checkpoint custody, credential-delivery ceremony, browser login,
API integration, worker suppression, exact-target acceptance or new signed
release has been implemented. Raised-transaction exceptions and lost-response
simulation are not process-kill/power-loss/WAL qualification. A logical
database restore is not a whole-VM rollback test or evidence of automatic
offline rollback prevention. Those remain implementation/acceptance gates.
