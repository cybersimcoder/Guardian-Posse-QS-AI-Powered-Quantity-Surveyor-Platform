# Pilot authentication and database configuration

**State: preparation only — nothing applied, API activation blocked.**

This draft applies only to `creatorvault-467515` / `gp-cloud-pilot-1` and
the publisher-signed manifest
`2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c`.
It is not an environment file, a migration, an authentication policy change
or permission to start the application. Preserve the existing PostgreSQL
cluster, its data and identities, the installed guards and all signed bytes.

## Source basis

Preparation independently rechecked the retained candidate's pinned publisher
signature and complete inventory. The signed API includes authentication-mode,
session-secret and database configuration references. Its 144 top-level
JavaScript modules total 12,695,281 bytes. Static string presence is only a
configuration hint: it is not evidence of complete route authorization,
migration completeness, scheduler inhibition or successful sign-in.

The current source also exposes a necessary qualification issue: startup
performs database/schema initialization and starts background schedulers.
Do not import the API to discover its settings, seed users, or test whether
credentials are correct. Do not infer full readiness from a health response.

## Authentication remains unselected

- Preserve existing identity ownership. The workspace's Clerk management
  check reported managed Clerk; this does not admit that tenant/keys to the
  VM or qualify an external deployment's login path.
- Do not copy workspace Clerk keys, signing secrets or customer identities.
- Do not switch the pilot to `GP_AUTH_MODE=local` merely because hosted keys
  are absent. Existing local identity code is not proof that every product's
  browser and protected API path supports it.
- Qualify the chosen browser/API identity path under the existing outbound
  isolation. Hosted-provider connectivity, public-key verification, backend
  identity lookups and frontend build configuration must be assessed rather
  than assumed. Do not relax the firewall or equate loopback access with
  authenticated human identity.
- No account or first administrator is created by preparation.

## Database proposal — not provisioned

| Item | Draft |
|---|---|
| Existing cluster | PostgreSQL 15 `gppilot`; preserve it |
| Local application endpoint | `127.0.0.1:5432` |
| Proposed synthetic database | `gp_pilot_synthetic` |
| Proposed schema owner | `gp_pilot_owner` |
| Proposed migration identity | `gp_pilot_migrator` |
| Proposed runtime identity | `gp_pilot_app` |

These are reserved proposals, not existing-state or privilege claims. The
intended owner/migrator/runtime separation requires an exact-release migration
plan and review of startup DDL before grants can be finalized. Do not give
the application PostgreSQL superuser access to bypass missing migrations.
If any proposed name already exists, preserve it and investigate; never reset
a password, drop a database, or recreate a role automatically.

## Draft environment contract

| Names | Preparation rule |
|---|---|
| `NODE_ENV`, `PORT` | Production mode; reserve/qualify a target port before use |
| `DATABASE_URL` | Future target-local application connection secret |
| `SESSION_SECRET` | Future independent target-local session signing secret |
| `PLATFORM_ENCRYPTION_KEY` | Future target-local encryption material; no dev fallback |
| `GP_AUTH_MODE` | Requires explicit mode and route-coverage qualification |
| `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY` | Conditional on admitted hosted identity design |
| `API_KEY_ENCRYPTION_KEY` | Conditional on encrypted-key features actually used |

Names are not values or deployment-ready settings. Do not generate or enter
credentials in chat, reuse workspace secrets, write a consumable `.env`, or
attach an EnvironmentFile to the API service during preparation. The
database layer can accept PG variables, but current startup initialization
also checks `DATABASE_URL`; PG variables alone are not complete evidence.

## Read-only target preflight

`scripts/cloud/prepare-pilot-configuration.py` emits a non-secret JSON draft
using the target's actual metadata. Its launcher is
`scripts/cloud/run-pilot-configuration-from-cloudshell.sh`.

The helper independently pins the qualified startup-control source, validates
the dedicated local account, holds the existing private startup lock and
requires the API to be disabled/inactive before and after inspection. It
rechecks the complete signed-runtime binding and reads only bounded top-level
signed JavaScript for named configuration hints, without executing it.

The sole PostgreSQL command uses the local Unix socket as the existing OS
postgres administrator, with a pinned catalog search path, an explicit
read-only transaction, statement/lock/connect timeouts and final rollback.
User startup files and password prompts are disabled, and `passfile=/dev/null`
prevents reading a stored password file. The query returns only expected
cluster settings, HBA parse-error counts, proposed-name existence flags and
metadata counts. It does not read application rows, password catalogs, or
customer database contents; it never applies SQL DDL/DML or creates credentials.
Existing objects become manual-review flags, not permission to overwrite them.

Expected result:
`PILOT_AUTH_DATABASE_CONFIGURATION_DRAFT_NOT_APPLIED`.
This result still carries `targetModeSelected: false`, `credentialsCreated: false`,
`schemaChanged: false`, `applicationStarted: false` and `activationBlocked: true`.
Twenty local control/launcher fixtures cover invalid foundations, signed-bundle
inspection bounds, read-only SQL, existing-name preservation and exact-byte
delivery. A simulated query is not a target database acceptance result.

## Operator-reported target result

The operator supplied
`PILOT_AUTH_DATABASE_CONFIGURATION_DRAFT_NOT_APPLIED` with helper SHA-256
`019c6a27d68d3dcef5c0afa514641b7f5b8d507dd033500a13ff4a9e17803032`.
Local validation matched the helper, manifest, foundation checks and complete
draft-result contract. This validates operator-supplied evidence; it is not
direct workspace access to the VM.

The result reported PostgreSQL `15.20` (`serverVersionNum: 150020`) at the
expected data directory and loopback port, data checksums enabled,
SCRAM-SHA-256 password encryption and zero HBA parse errors. No non-template
database other than `postgres` was found; the proposed synthetic database and
all three proposed role names were absent. The `postgres` public-schema table
count was zero, and the draft's manual-review list was empty. These observations
do not establish that every possible role or database object was inventoried.

The static scan reported the expected 144 signed JavaScript files and
12,695,281 bytes, configuration-name hints and DDL strings, without qualifying
authentication coverage or schema completeness. No authentication mode,
credentials, application account, environment file or schema was applied.
The API remained disabled and had not started; activation remained blocked.

After this draft, separately qualify identity, exact-release schema and
least-privilege grants, secure credential delivery, port binding and all
startup/background effects. Activation and live-data admission stay separate.

The authenticated-release static assessment is recorded separately in
[PILOT_SIGNED_RELEASE_READINESS_REVIEW.md](PILOT_SIGNED_RELEASE_READINESS_REVIEW.md).
It identifies first-admin enrollment, startup DDL, and background effects as
specific blockers; this configuration draft did not resolve them.
