# Windows Jacob attachment qualification

## Current disposition

**Incomplete — operator approved isolated testing; Windows-native evidence is pending.**

An unsigned Windows x64 QA candidate was prepared on Linux using the maintained
`dist:win:x64` path with separate output, signing disabled and publication disabled.
No Windows session was available. No installed application, shortcut or user
state was changed. The previous release archives were not replaced.

The operator subsequently selected an **operator-run Windows session**.
A private download handoff was prepared with two transport ZIPs (each under
100 MiB), a review kit, and an offline start page. Reconstructing the actual
transport members reproduced the exact candidate package SHA-256 recorded below.
The review kit carries the unchanged candidate record, hash-matched source
inputs, synthetic fixtures, original NOT_RUN evidence template and test logs.
No application was launched as part of that transfer preparation.
The operator selected self-review and a separate Windows test account, then
responded **Approve for isolated testing** for the exact package hash below.
This is the operator's reported review decision and scoped test authorization,
not an independently witnessed review or a Windows test result. Actual target
isolation and all native observations remain unverified. Preserve the original
candidate and NOT_RUN record; record this approval in a separate operator run
sheet. No signing, installation change, security-policy bypass or publication
is authorized.

## Exact candidate

- Package: `GuardianPosse-LSOA-0.1.0-win-x64.zip`
- Package SHA-256:
  `a43799f33c52419d8a07e52dc51da93a3f8c3c516c9e147237e1ed4d0a082934`
- Extracted executable SHA-256:
  `a3ce8ce8bec282590330fc7e07e5949c6c6eb96bdd65d9b3aca80c5cdf924e23`
- Classification: **UNSIGNED_QA_ONLY**
- Operator review decision: **APPROVED FOR ISOLATED TESTING**
- Approval basis: explicit operator response in this chat for this package hash;
  original candidate record remains **PENDING** as historical preparation evidence.
- Windows-native acceptance: **NOT_RUN**

The private workspace retains the candidate under
`generated-artifacts/lsoa-windows-attachment-qa/2026-11-27T21-41-37.112Z-62ea94b7-7a28-439a-a0da-e2fabed70ed6/`.
This ignored directory is not committed or published. It contains the ZIP,
source/runtime hash inventory, synthetic Unicode text and XLSX inputs, original
NOT_RUN evidence template, preparation log, source-test log and native procedure.
The interrupted earlier output was preserved separately and is not a candidate.

## Observed checks, not physical acceptance

- Desktop source suite: **175 passed, 1 skipped, 0 failed**.
  The skipped test was the Chromium-driven Jacob renderer integration case.
- Fresh Windows ZIP: extracted and checked for its x64 PE launcher.
- Extracted ASAR: 44 runtime files matched the current compiled runtime and
  regulation files.
- XLSX worker: present as a real unpacked file and matched the compiled worker.
- New preparation tests: exercised default NOT_RUN evidence, synthetic Unicode
  and XLSX inputs, and rejection of missing, changed or incorrectly packed workers.
- No packaged GUI, native picker, actual Windows worker or approved model
  inference was executed here. These checks cannot establish those outcomes.

## Outstanding native cases

A separate PowerShell evidence collector was prepared after the operator asked
to proceed with scripted checks rather than repeat the approval workflow.
It retains the exact historical package/manifest pins, compares the full
extracted inventory against the ZIP, verifies synthetic fixtures, and can read
metadata-only loopback endpoints. It neither rebuilds nor launches Jacob.
Existing same-package observations can be imported as unreviewed operator
reports with original times and explicitly selected evidence hashes.
This adds no native PASS result. See
[the collector instructions](../../../docs/offline-edition/LSOA_WINDOWS_ATTACHMENT_COLLECTOR.md).

Collector verification in the Linux preparation workspace:

- Focused attachment, renderer, spreadsheet, candidate and collector tests:
  **35 passed, 0 failed, 0 skipped**.
- The actual approved ZIP and its retained extracted tree: **156 files matched**
  through the PowerShell byte-comparison helper.
- All three original synthetic fixtures matched, including Unicode filenames.
- Real controlled-loopback metadata tests covered metadata-only requests,
  redirect refusal, response bounds and missing-model rejection.
- These used PowerShell 7 on Linux. The actual Windows collector run, Windows
  PowerShell 5.1 compatibility and native application outcomes remain unverified.

Every case remains **NOT_RUN**: Attach file, native cancellation with empty and
existing selection, Unicode/spaced names, Remove, denial with no inference,
selected content at the approved model input boundary, close/reopen custody
clearing, and execution of the packaged XLSX worker.

Use [the native evidence procedure](../../../docs/offline-edition/LSOA_WINDOWS_ATTACHMENT_QA.md)
under the operator's scoped test approval, verifying the exact bytes and separate
test account before launch. Return sanitized native evidence for review.
Signing, installation changes and publication require separate authorization.
Do not mark this qualification accepted from source fixtures or static checks.
