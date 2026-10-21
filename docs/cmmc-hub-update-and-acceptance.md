# CMMC documentation — Mac Hub update and acceptance

## Current status

**PREPARED TOOLS — NOT INSTALLED — NOT PRODUCTION QUALIFIED**

This procedure applies separately to the MacBook Hub and Mac mini Hub.
Each retains its own identity, evidence, credentials and observations.
Pi 1 and pentesting Pi 2 retain their present roles and independent credentials.
No Pi installation, scanning, network change or remote command is authorized here.

The existing native isolated builder discovers the AI Governance Evidence app
along with the other Hub frontends. Use that maintained build path; do not
substitute the old Guardian Posse Offline Edition DMG or create a second launcher.

Private GitHub source access must be verified before an exact new source handoff
can be issued. A local workspace commit is not evidence that GitHub or an
installed Hub contains those bytes. No source publication or cutover is performed
by the accompanying verifier.

## 1. Preserve the working installation

- Do not build in, reset, overwrite or delete the working Hub checkout.
- Preserve the database, document storage, `.env.offline`, Keychain entries,
  Nucleus identity, fleet credentials, launcher and current recovery evidence.
  Do not copy those identities to another Mac.
- Verify the existing backup and an independently reviewed recovery procedure.
  A backup filename or checksum alone is not a successful restore observation.
- Keep FileVault. The selected Mac mini startup policy is recovery after unlock
  and user sign-in, not unattended pre-login operation or automatic login.
- Use a separate, pinned source review checkout and a new private build stage.
  Do not overwrite an earlier failed stage or replace its lockfile.

## 2. Prepare the source and build — after access is restored

First obtain the freshly verified private-repository commit and tree through the
authorized source connection. Verify the checked-out source against those pins.
Stop on missing files, dirty source, stale dependencies or mismatched pins.
The local checkpoint recorded with these tools is explicitly **not** a
GitHub-verified transfer pin.

Follow `scripts/offline/build-isolated-mac-hub.cjs` and its maintained companion
`mac-isolated-build-source.cjs`, rather than invoking the host installer in the
cloud. The existing staging/build tools require native Mac Node 22+, pnpm
10.26.1, frozen dependencies and disabled lifecycle/pnpmfile hooks.
Use the selected native Node executable without changing global tool selection.
Dependency preparation can require a connection; do not claim that it ran
air-gapped. Read the existing native build notes before execution.

Require fresh API, Nucleus SDK, Guardian QS and AI Governance Evidence outputs,
not merely a cached `dist/` or a healthy old listener. Preserve build receipts
and exact source/output inventories. A build completion receipt is not signing,
installation, data recovery or physical acceptance.

Stop before cutover while the existing security, installer or freshness release
gates fail. Resolve private-key scan findings without exposing key contents.
Require the appropriate independent release signatures and native Mac checks
for the release being installed. Do not sign with a newly invented trust root.
Use the existing reviewed installation and rollback path only after these gates
and an explicit operator cutover review.

## 3. Create a real local baseline

On the installed candidate Hub, using the authorized local operator session:

1. Open AI Governance Evidence → Evidence Collection Center → CMMC Documents.
2. Select actual owned evidence with accepted reviewed mappings. Enter the real
   boundary and an implementation narrative. Confirm only genuine deficiencies.
3. Save the SSP, POA&M and retained evidence index. Optional Zo assistance remains
   an explicitly approved metadata-only file exchange; no live air-gap exception.
4. Independently retain the three expected SHA-256 values from the authorized Hub
   revision/export information. Do **not** compute replacement expected values
   from downloaded files just to make this check pass.
5. Download both HTML documents and the exact index JSON without editing,
   reformatting or regenerating them. Retain the workspace/revision identifiers
   privately so the same documents can be reopened.
6. Run the supplied `verify-cmmc-hub-exports.mjs --help` with the existing native
   Node executable. Supply the three downloaded files and their independent pins,
   `--phase before-restart`, and a new `--output` report path. Preserve its
   printed `reportSha256` independently.

The verifier reads only the files explicitly selected by the operator and writes
one new private report. It does not contact a service, read source evidence or
credentials, operate Keychain, change a database, install software, restart the
Hub or command a Pi. It refuses digest mismatches, wrong document layouts,
symlink inputs, changed inputs, missing baseline pins and output overwrites.

## 4. Witness persistence after restart

Arrange the approved disconnected test, including recovery access, with the
operator. Restart the Hub through the existing procedure; do not use this guide
as authorization to change supervision, power policy, FileVault or the network.
On the mini, unlock and sign in normally before checking Hub recovery.

Reopen the **same** saved workspace/revision. Do not compile a new package.
Download the same three exports into a separate folder. Run the verifier again
with the original independent pins, `--phase after-restart`, the earlier report
via `--baseline`, its preserved digest via `--baseline-sha256`, and a fresh output.

A successful comparison reports **EXPORTED_BYTES_MATCH_PINS**, not READY.
Its phase is an operator label: matching exports do not independently prove a
physical restart, the same device, correct deployment, signatures, source-file
custody, verified human identity or a CMMC control determination.

Retain separate actual-host source/build identity, startup/restart observations,
same-host continuity, storage and backup/recovery observations, and operator
review. Verify generic Report Studio editing cannot discard the compiled
practices/index bindings. Repeat independently on the second Mac.

Only the reviewed native acceptance process can decide whether the Hub update
is accepted. All CMMC practices remain NOT_ASSESSED; document acceptance is
never an assessment, approval, certification or authority to operate a Pi.
