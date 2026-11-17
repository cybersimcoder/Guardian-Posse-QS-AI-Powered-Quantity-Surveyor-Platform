# Owner-only Google launch: confirmed errors and repair

## Current outcome

**Root cause confirmed; repair locally tested; VM application blocked by Google
authentication.** The final Google handoff timed out. No migration was uploaded
or executed, and no restore rehearsal ran. This is not a completed deployment.

The working VM-local login remains accepted. Do not rerun initial provisioning,
reset accounts, import projects, enable boot, expose public ports, weaken
authentication, or alter installed immutable releases.

## Evidence

The authenticated read-only diagnostic ran once on the existing
`gp-cloud-pilot-1`, project `creatorvault-467515`, zone `us-central1-a`. Its
retained report passed strict schema/key validation after terminal reconnection.

| Check | Observed |
|---|---|
| Current API and web | Active, persistently boot-disabled, `Restart=no` |
| Core account/project/admission tables | Present; app role has SELECT |
| Public service tables | All three absent |
| Runtime CREATE in public | Denied |
| Registry on API 3100 and web 8080 | Both HTTP 500 |
| KEV stats on API 3100 and web 8080 | Both HTTP 500, missing database object |

Canonical source queries the absent tables. The admitted initial schema
explicitly excludes separately initialized service tables, while cloud startup
deliberately disables their automatic DDL. This is not a reason to re-enable
automatic startup/schema/seeding work or grant runtime CREATE.

Intermittent session/other 503 responses remain a separate unresolved finding.
Do not claim this repair addresses them until fresh checks establish that.

## Reviewed additive migration

`scripts/cloud/owner-stage-catalog-schema.sql`:

- Single guarded transaction with timeouts and a database advisory lock.
- Requires the existing admitted database and least-privilege roles.
- Adds only the missing empty partner and KEV service tables plus a small
  schema-admission record under the existing runtime-role namespace.
- The namespace is owned by the non-login owner role, not the runtime.
- Uses the existing default `"$user", public` search path without changing role
  settings. Nondefault role/database search paths cause refusal.
- Refuses a pre-existing namespace or collisions with public names.
- Grants runtime SELECT only; CREATE and every write privilege are denied.
- Exercises the actual registry/KEV SELECTs under the runtime role.
- Checks the original public-schema column snapshot is unchanged before commit.
- Does not seed partners, invent KEV data, import records, or contact a network.
- Does not edit old admission records, application bytes, account rows, role
  memberships, service definitions, boot settings, firewall rules or IAM.

The new service schema is deliberately separate from the frozen public-schema
baseline. Future verification must inventory it explicitly rather than treating
the continued absence of these names in `public` as a new failure.

This SQL is **operator-admitted**, like the original source-derived database
schema. It is not publisher-signed application code and must not be described as
such. Any actual application-byte corrections still require signed successors.

## Reviewed fresh-backup/disposable-restore runner

`scripts/cloud/qualify-owner-stage-restore.py` requires root, the exact VM
hostname, mounted private data storage and an explicit execution flag.

It writes a new private custom-format backup, hashes it, restores it through a
dedicated non-superuser SQL role into a uniquely named disposable database, and
checks restored core/service tables. It never restores over the live database.
Main-database access from the helper is restricted to one exact reviewed
read-only fingerprint query plus native `pg_dump`. Passwords or bearer tokens
are never extracted or printed.

It removes only scratch objects whose generated names and ownership match,
retains the root-private backup/report, and checks that live account identity/
role, projects and public-schema fingerprints are unchanged. Failures remain
explicit, including scratch cleanup failures.

Safety tests are not evidence that the live restore passed. A successful
on-host disposable restore is not off-host recovery or full-host reconstruction.
The helper has not yet run on the VM.

## Verification already completed

```sh
python3 scripts/cloud/test-owner-stage-diagnosis.py
python3 scripts/cloud/test-owner-stage-catalog-schema.py
python3 scripts/cloud/test-owner-stage-restore.py
```

Eight diagnostic tests, seven real isolated-PostgreSQL tests, and seven
restore-runner safety tests passed. Real database tests used a fresh local,
socket-only PostgreSQL cluster, not the application's development or live DB.

Covered refusal/rollback cases include public-name collisions, repeat
execution, custom search paths, runtime DML/DDL, mid-transaction failure,
foreign-host execution, main-database writes and wrong-owner scratch cleanup.

## Resume without repeating completed work

1. Obtain a fresh operator-authenticated Google session. Do not request a new
   repair approval or the already accepted app login.
2. Upload both small reviewed files into Cloud Shell. Verify exact workspace
   hashes in Cloud Shell before execution; retain output and exit markers.
3. Apply the SQL once via the existing VM's IAP SSH and local PostgreSQL peer
   authentication. A disconnect requires retained-output recovery, never a
   blind rerun. A guard refusal requires investigation, not bypass.
4. Confirm the two public endpoints return successful application JSON on both
   loopback ports, using real empty catalogue results rather than fake data.
5. Run the explicit disposable-restore check. Recover its retained report if
   disconnected. Do not mark off-host recovery qualified.
6. Continue the real owner Projects workflow and investigate any remaining
   errors. Keep project import paused until the other acceptance gates pass.
