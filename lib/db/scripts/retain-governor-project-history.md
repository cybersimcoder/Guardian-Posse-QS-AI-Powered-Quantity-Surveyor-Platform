# Governor project foreign-key retention migration

Status: source prepared and disposable-database tested only. No live migration
is authorized by a source merge. This procedure prevents parent project
deletion from cascading away the six Governor history families; it is not a
complete retention policy or signed-release acceptance.

## Approved deployment prerequisites

1. Obtain a separately approved database change window, exact database/schema
   identity and source commit. Review the SQL bytes and the schema diff. Use the
   established managed development-schema/Publish flow where applicable; do not
   bypass that flow with direct production DDL.
2. Verify a recoverable backup under the operator's existing custody procedure.
   Pause affected project deletions and Governor mutations for the change
   window. Identify long-running transactions that might block exclusive locks.
3. Independently read back the target schema: `qs_projects(id)` and all six
   `guardian_governor_{agents,tools,policies,proposals,approvals,receipts}` tables
   must exist. Each `project_id` must have exactly one validated, nondeferrable,
   single-column foreign key to that schema's `qs_projects(id)`, with simple
   matching, default update behavior and either CASCADE or RESTRICT deletion.
   Missing structures or drift require review, not automatic repair.

## Migration behavior

`retain-governor-project-history.sql` is an explicit transaction, not a startup
hook. Its target is `current_schema()` from the connection's reviewed
`search_path`; explicitly verify that value before executing. Do not rely on an
unreviewed role default or set a schema containing untrusted objects.

The migration takes an ACCESS EXCLUSIVE lock on the parent and each of the six
children, replaces CASCADE project foreign keys with validated RESTRICT foreign
keys using their existing names, and commits all changes together. Already
matching RESTRICT constraints are retained, allowing repeat execution.
No history rows, identifiers, sequence values or receipt bytes are rewritten.
The 5-second lock timeout and 60-second statement timeout bound each lock wait
and the migration statement; do not remove them to force a busy deployment.

Apply the SQL with the established SQL client configured to stop on the first
error (for psql, `ON_ERROR_STOP=1`). On any error, issue ROLLBACK/close the
connection and investigate; earlier constraint replacements must not be committed
separately. Missing tables, unexpected foreign keys and validation/locking
failures leave the transaction uncommittable. Do not drop retained data to make
the migration pass.

## Verification and recovery

After an approved deployment, independently inspect `pg_constraint` joined to
the target schema's relations and columns. Require exactly six matching
`project_id -> qs_projects.id` foreign keys, `confdeltype = 'r'`,
`convalidated = true`, `condeferrable = false`; record constraint names and exact
source/change identity with the deployment evidence. Verify the installed schema
matches the Drizzle declarations so a later push does not restore CASCADE.
Do not delete real projects as a production smoke test.

Before committing, any failure is handled by transaction rollback; history
remains under the prior constraints and the release gate remains unresolved.
After committing, leave RESTRICT in place if application rollback is needed.
Restoring CASCADE reintroduces evidence loss and is not an automatic rollback.
Any later retention/archive/purge process needs its own approval and qualification.

Disposable PostgreSQL tests exercise exact row preservation, all six direct
delete denials, history-free deletion, multi-project atomicity, writer/deleter
ordering, migration repeatability and atomic refusal on missing/drifted schema.
They do not establish deployed schema state, real-role least privilege,
backup restoration, operator custody, audit-write recovery, WORM protection
or native/signed-release acceptance.
