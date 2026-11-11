# Consolidated offline authentication repair

VeriGate and CRTA evidence gates remain required. A missing Clerk key must never
be repaired by removing receipt checks, resetting accounts, rotating signing
keys, promoting an installation operator, or treating local people as cloud
tenant identities.

## Maintained implementation

- Native launchers explicitly select `GP_AUTH_MODE=local`; frontends select
  `VITE_GP_AUTH_MODE=local` without consuming retained cloud publishable keys.
- Both application Clerk decoration passes respect the explicit local mode.
- API cloud-session reads use the shared offline-aware adapter. In local mode
  it returns no cloud subject and does not invoke Clerk. Existing local
  authorization remains responsible for local access. Cloud-owned workflows
  without a separately authorized local adapter remain denied.
- The API-wide source guard rejects new direct SDK session-reader imports.
- The alternate full-suite launcher uses `dist/index.mjs`, rejects a failed
  build, and preserves rather than takes over an existing listener.

This repairs an authentication dependency, not evidence provenance. Anonymous
401 responses are expected, not fresh-receipt acceptance. Neither a successful
build nor these source checks qualify an installed Mac.

## Physical Mac update boundary

Do not overwrite a physical checkout from the workspace. Source files beside a
listener do not establish which executable that listener loaded. In particular,
a present compiled entry can keep serving old logic after source is changed.

Before a native update:

1. Identify the unique owned listener, its working directory and entrypoint.
   Keep raw process arguments, environment and credential values private.
2. Verify source preimages and the complete candidate byte set. Retain an
   owner-private recovery copy of every changed file and complete prior compiled
   output, including lazy-loaded chunks. Obtain acceptance for the recovery path.
3. Use the qualified native toolchain and build in a reviewed staging layout.
   Never replace a live distribution while it may load its remaining chunks.
   Never substitute a cloud-built native dependency for a qualified Mac one.
4. Plan an explicit bounded interruption of the existing API supervisor. Retain
   its real launch configuration; do not kill listeners, change nginx ownership,
   create a competing startup stack, or restart unrelated services.
5. Verify the installed candidate and running entry after cutover. Exercise
   anonymous/invalid identity denial, role restrictions, existing local sign-in,
   cloud-only denial and supported authenticated local reads.
6. Inspect actual source-bound fresh VeriGate/CRTA evidence. Check retained
   bytes, integrity, trusted issuer, policy and freshness independently. Report
   receiver custody/relay acceptance separately. Do not generate demo receipts
   to satisfy the freshness check.

If the running entry, recovery path or candidate trust is unknown, stop before
cutover. Do not call a source-only change an installed repair.

## Regression checks

Run the focused offline identity/cloud-session and native governance tests, the
Clerk exchange and Pi authorization regressions, and local-installer tests.
Use the disposable-database runner for full-app and tenant integration tests;
never point those tests at the working Hub database.

The full-app regression covers explicit local mode with absent Clerk keys,
both API prefixes, VeriGate summaries, Nucleus status, SpiderClaw health,
cloud-owned legal history and Clerk exchange denial. This is source regression
coverage, not a physical-Mac acceptance receipt.
