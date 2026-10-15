# Both Mac Hubs first: installation and combined verification

## Scope and safety

The first gate covers the **MacBook Hub and Mac mini Hub**. Sovereign Pi 1 is
deferred and cannot block this Mac-only gate. This does not change Pi roles,
enrollment, networking or the separate native GP_RTOS acceptance requirements.

The coordinator is built source tooling, not an installed or signed release.
It produces **NOT_READY / OBSERVATION_ONLY** reports even when every automated
observation passes. It cannot install, migrate, enroll, restart, restore, enable
services, approve actions or authorize cutover. It performs fixed read-only
local probes and writes only a newly requested report. It does not run model
inference, pull weights or test active security actions.

Preserve the working installations. Native candidate preparation can remain
isolated on the MacBook before transferring the same verified release bytes
to the mini. Do not transfer Keychain credentials, owner pins, sessions, live
databases or environment files between machines.

## One combined command per Hub

Run from an independently reviewed, clean candidate checkout on **each Mac**,
using the already qualified scoped Node 22 / pnpm 10.26.1 toolchain. Do not
change the global Node/pnpm selection or run dependency installation to make a
diagnostic pass.

Before running, set these non-secret shell variables to actual reviewed values:

| Variable | Required value |
| --- | --- |
| `REVIEWED_HUB_COMMIT` | Independently reviewed full immutable source SHA; not automatically adopted from HEAD |
| `HUB_PORT` | Actual selected local Hub gateway/API port; no assumed free port |
| `EXISTING_INSTALLATION_RECEIPT` | Absolute path to the retained installation receipt; never a newly fabricated replacement |
| `PRIVATE_NEW_REPORT` | Absolute path to a new file outside the checkout in an owner-private, non-synced directory |

**MacBook terminal:**

```bash
node scripts/offline/mac-hub-combined-checks.mjs \
  --root "$PWD" --hub macbook \
  --expected-source-commit "$REVIEWED_HUB_COMMIT" \
  --port "$HUB_PORT" --receipt "$EXISTING_INSTALLATION_RECEIPT" \
  --phase online --output "$PRIVATE_NEW_REPORT"
```

**Mac mini terminal:** run the same command with `--hub mini`, using the mini's
own port, receipt and new report destination. Do not reuse the MacBook's receipt.
The hub label is an operator declaration, not authenticated device identity.

If no existing installation receipt is available, omit `--receipt` and its value.
The safe live and dependency observations still run, while baseline/Keychain,
ports/LAN and security checks remain explicitly not tested. Do not initialize
accounts or create a receipt just to clear the check.

Use `--phase offline` only to collect the offline configuration observations.
This command does not disconnect WAN access or verify effective zero egress.
Undefined variables, invalid source pins and unsupported arguments fail closed.
Never use an automatically selected `HEAD` as independent source approval.

### Exit codes and outputs

- **20:** a valid observation report was produced, still **NOT_READY**. This is
  deliberately not a success code for installation pipelines.
- **1:** invalid inputs, collection/output failure or an occupied destination.
  Previously written reports are never overwritten.

`checks` preserves individual PASS, FAIL, BLOCKED and NOT_TESTED results.
`automatedObservations` summarizes only the observations, never production
acceptance. `acceptance` lists the remaining live/release gates and next steps.
Reports are created with mode 0600. Console output contains the same diagnostic
report: do not redirect it to a public log. These are private diagnostics, not
a credential export or publicly shareable release certificate.

## Combine the two reports

Move only the diagnostic JSON reports through an approved private transfer.
Keep each original. Set `MACBOOK_REPORT`, `MINI_REPORT` and
`PRIVATE_NEW_SUMMARY` to their actual absolute paths, then run:

```bash
node scripts/offline/combine-mac-hub-reports.mjs \
  "$MACBOOK_REPORT" "$MINI_REPORT" --output "$PRIVATE_NEW_SUMMARY"
```

The summary requires one report per role, preserves both sets of checks,
recomputes observation outcomes and flags missing checks, source mismatch,
phase mismatch and stale/future capture timestamps. Default freshness is five
minutes, so coordinate capture on both hosts near the time of comparison.
Older reports remain useful historical observations but cannot pass freshness.
No clock tolerance, label or matching commit authenticates hardware. Reports
are unsigned, mutable local observations; this comparison is not admission,
signature verification, receipt-chain verification or an authorization API.

## What is combined automatically

- The maintained clean-source-pin gate (including hidden Git index flags).
- Native Apple Silicon and literal-loopback live preflight observations.
- Fresh API runtime declarations, per-service health and anonymous journal
  denial observations.
- Available Node, exact installer pnpm, Poppler commands, Tesseract and English
  OCR data, without package installation or Corepack network downloads.
- When a retained receipt is supplied: the maintained equipment/baseline
  collector, including Keychain correspondence, configured ports/LAN, receipt
  freshness/source binding, native security settings and online/offline mode.
- Independent collector failures remain visible rather than hiding other results.

The selected port is passed to both HTTP collectors. The existing baseline
port/LAN script separately checks its configured profile; it is not proof that
the running process, launchd configuration and explicit selected port agree.
That agreement remains an installed-runtime acceptance gate.

## Installation sequence after checks

1. **Source admission:** independently verify the intended private production
   repository, live branch and approved immutable candidate. This guide does
   not invent a clone URL or release pin and does not authorize a Git push,
   merge, publication or update of an occupied checkout.
2. **Preserve state:** obtain accepted recovery of each Hub's existing database
   and identity custody. Private executable-schema review stays Mac-local.
   Database login, archive listing and generic health are not recovery proof.
3. **Build in isolation:** follow
   `scripts/offline/mac-nucleus-production-installation.md`, with the scoped
   toolchain, frozen hook-disabled dependencies, native regression gate and
   full delivered-byte inventory. Do not reuse cloud x86-64 PDF-tool binaries
   on Apple Silicon; qualify Mac-native tools and the installed API PATH with
   actual text and scanned-PDF fixtures.
4. **Release gate:** verify native architecture and independent release,
   payload and applicable Apple signatures/notarization. Carry current
   privacy/terms disclosures. Resolve current whole-project release failures
   and stale integrity inventories; a focused test pass is not a full-suite pass.
5. **Approved installation:** reuse the maintained `install-mac-hub.sh`
   procedure only for a reviewed fresh target, or a separately reviewed existing
   runtime cutover. Its earlier setup phases can change dependencies, database
   configuration and state. Do not run it merely to repair a failed diagnostic.
   Refuse occupied services/ports before mutations. Preserve nginx ownership.
6. **Live workflows:** verify each supported Hub-linked app, local access,
   authorized and denied operations, real Nucleus encode/decode, retained PCM
   disposition, SpiderClaw terminal outcomes and VeriGate continuity. Record
   unavailable local adapters as incomplete rather than linking to cloud pages.
7. **Recovery and final review:** verify restart and reboot after unlock/sign-in
   with FileVault preserved. Repeat independently on both machines. Actual
   recovery trials and service changes require separate approval. Do not infer
   one machine's acceptance from the other's results.
8. **Pi later:** qualify Sovereign Pi 1 separately after the Mac gate. No Pi
   installation, identity cloning, port renumbering or active scanning is included.

This build supplies the combined observation tooling and operating sequence.
Signed release delivery, reviewed source transfer, installation and physical
acceptance remain separate work requiring real target evidence.

## Regression checks

```bash
node --test scripts/offline/test-mac-hub-combined-checks.mjs \
  scripts/offline/test-mac-hub-live-preflight.mjs \
  scripts/offline/test-mac-hub-qualification.mjs \
  scripts/offline/test-mac-hub-baseline.mjs
```

Synthetic fixtures test coordinator behavior, not either physical Hub.
