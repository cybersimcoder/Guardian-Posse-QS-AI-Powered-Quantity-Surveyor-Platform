# Qualifying the delivered cloud API before signing

This is **source/build qualification**, not publisher verification or Google
target acceptance. Do not activate the existing Google VM on the strength of
these tests. The target's identity mode, owner provisioning, schema/grants and
secret delivery still require their own admission.

## What is checked

The runner creates and verifies its own disposable PostgreSQL cluster. It
never takes a development or production database URL from the caller. The
schema comes from the maintained Drizzle schema plus the strict bootstrap
helper. Only synthetic accounts are inserted.

The API runs from the hash-checked candidate archive, in an unrelated temporary
working directory with a private HOME and an explicit environment without
workspace credentials. The runtime DB role is not an owner or superuser and
cannot create tables. Its DB connection uses the fixture's private Unix socket,
not a TCP network route.

A separate Linux user/network namespace permits local HTTP requests while
requiring external IPv4 and IPv6 connectivity to be unavailable. Failure to
establish isolation aborts the test; there is no unisolated fallback.

Checks cover:

- actual application-route loading, not just the bootstrap health port;
- public first-admin setup rejection through both supported API paths;
- synthetic local-account login and `/platform/me`;
- viewer rejection and super-admin admission at the local user-management route;
- inactive-user and incorrect-password rejection;
- identity persistence after a real API process restart;
- unchanged public relation/column snapshot and known seed-table row counts;
- absence of the observed import-time DDL errors and automatic FPE/EIA seeds;
- explicit cloud-only scope; native delivery acceptance is not run and is not
  claimed by this fixture.

This is not exhaustive coverage of every product endpoint, tenant boundary,
external service, browser interaction or background scheduler. The immutable
boot metadata deliberately does not claim all import effects are qualified.

## Run it

Requirements: Node 22, the workspace's pnpm dependencies, Python 3.11 or newer,
PostgreSQL 15 tools on `PATH`, Linux `unshare`, and kernel support for private
user/network namespaces.

First build a **new** complete candidate:

```sh
node scripts/cloud/build-cloud-release.mjs generated-artifacts/CHOOSE_NEW_NAME
```

Then run the qualification without inheriting workspace credentials:

```sh
env -i PATH="$PATH" HOME="$HOME" LANG=C.UTF-8 \
  PGPASSFILE=/dev/null PGSERVICEFILE=/dev/null \
  GP_CLOUD_FIXTURE_CANDIDATE="$PWD/generated-artifacts/CHOOSE_NEW_NAME" \
  bash artifacts/api-server/scripts/test-with-ephemeral-db.sh \
  --config qualification/vitest.cloud.config.ts
```

The test records the exact manifest digest and local PostgreSQL/Node versions
in `generated-artifacts/cloud-api-cold-boot-report.json`. A local PostgreSQL
minor version different from the Google target is not exact-target acceptance.
Failed API fixtures are retained for diagnosis; the disposable DB is stopped
and removed on exit.

## Build-specific safety

`--cloud-pilot` embeds the cloud startup policy at compile time. An environment
variable cannot reopen public first-admin setup or enable the guarded automatic
startup work and mutable runtime relays in those bytes. Normal builds retain
their established behavior.

The packaged Sovereign manifest is delivery metadata. Loading it does not grant
canonical-source custody, native installation authority or signature trust.
Native delivery still checks the explicitly approved canonical root.

Prepare a signing handoff only after the exact intended candidate passes.
Older handoffs do not acquire newer source fixes and must not be described as
containing them.

Clean source checkouts do not need retained frontend output: the builder reads
each reviewed artifact's previewPath and checks that the generated asset base
matches it. Its shared-runtime inventory uses explicit `--cloud-only` mode;
native archive hashes remain outside that check. The default inventory command
still requires and verifies all declared native archives.

Before staging dependencies, the cloud builder prepares the canonical portable
PDF/OCR build-host tools and runs the existing real text/scanned-resume tests
with its restricted PATH. This does not qualify the Google target's separately
installed PDF/OCR tools.
