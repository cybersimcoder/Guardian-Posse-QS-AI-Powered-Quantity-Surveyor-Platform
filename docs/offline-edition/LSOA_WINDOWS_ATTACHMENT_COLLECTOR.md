# Windows Jacob attachment evidence collector

This is a separate, read-only collector for the already approved unsigned QA
package. It does not rebuild or change that application. The operator's existing
approval for isolated testing still applies to those unchanged package bytes.
Do not repeat approval questions just to collect missing evidence.

## Run in the separate Windows test account

1. Download and extract **Windows Jacob attachment collector** into a new folder
   **outside the extracted app folder**. Keep your existing installed Jacob,
   shortcuts, `.lsoa`, credentials and state untouched.
2. Open normal PowerShell in the collector folder. Administrator access, Node,
   pnpm, Python and new modules are not required.
3. Run:

   ```powershell
   & .\collect-windows-attachment-evidence.ps1 -SeparateTestAccount
   ```

4. Enter the full path to the assembled QA ZIP and the full path to its already
   extracted app directory when prompted. The directory must contain
   `Guardian Posse LSOA.exe` directly. Do not choose the installed application or
   extract collector files into the app directory; extra app files are refused.
5. Return `windows-attachment-report.json` from the new folder shown by the
   collector, together with its `SHA256SUMS.txt`.

The flag records your attestation that you are in the separate test account; it
does not independently prove account isolation. The script does not launch the
app, install anything, sign code, change execution policy or bypass Windows
protections. If normal execution is blocked by policy, return the exact error
through the approved private channel; do not use `-ExecutionPolicy Bypass`,
disable SmartScreen or change policy to make the run appear successful.

The kit carries the exact historical `candidate.json` and synthetic files. The
collector pins both the candidate manifest and approved ZIP hashes:

```text
ZIP:
a43799f33c52419d8a07e52dc51da93a3f8c3c516c9e147237e1ed4d0a082934

Candidate manifest:
2a8fb89532335521501892efcb369a96139ca73cc1f875c2da71fea993b11d64
```

Historical PENDING fields in that immutable preparation manifest are not new
approval requests. The subsequent operator approval is retained separately.
Never edit the manifest, script pins or existing evidence to make different
bytes pass. A rebuilt or re-signed app needs its own byte binding and approval.

## What is automatic

- Windows version/build/architecture, without account or computer names.
- Approved ZIP SHA-256 and exact candidate-manifest identity.
- All extracted files compared with the actual ZIP, including executable,
  ASAR, unpacked XLSX worker, DLLs and other runtime files.
- Missing, altered and unexpected extracted files are refused.
- Unsafe archive paths, case-colliding names, symlinks/reparse points and
  oversized archive inventories are refused.
- Exact synthetic text/XLSX fixture hashes, including Unicode/spaced names.
- UTC collection times and a hash of the new report.

Every run uses a fresh results folder. Existing reports are not overwritten.
The only writes are inside that new folder and, when absent, its selected parent.
There is no installer, app launch, file watch, model download, training or relay.
No app profile or general log directory is discovered or scanned.

## Optional local model metadata

To also record the already-approved local model's reported runtime version,
exact tag and digest:

```powershell
& .\collect-windows-attachment-evidence.ps1 -SeparateTestAccount -CheckLocalModel
```

The script will additionally ask for the exact model tag. Default origin:
`http://127.0.0.1:11434`. An explicitly supplied `-ModelOrigin` must be an HTTP
origin on `127.0.0.1`, `localhost` or `::1`, without credentials, query, fragment
or a path. Only `GET /api/version` and `GET /api/tags` are allowed. Redirects,
proxies, cookies and default credentials are disabled. Requests have a five-second
deadline and one-MiB response bound.

Missing/unreachable models are reported BLOCKED and the command returns a
failure after saving the report and any passed static checks. The script never selects a
different model, sends a question or calls a generation endpoint. Reported
metadata is not runtime attestation, app model approval, proof of model input,
or proof that a denied action produced no inference.

Run before and after a native test session if needed; preserve both reports.
That establishes two metadata observations, not continuous identity monitoring.
Do not stop or reconfigure an existing model service just for collection.

## Reuse observations you already collected

Do not repeat checks solely because this collector is new. Prior observations
can be included when they actually concern this exact package and retain their
original times and evidence. Unrecorded recollections remain operator reports,
not automatically verified native results.

The kit's `operator-observations.NOT_RUN.json` starts with all nine cases NOT_RUN.
Fill a **new copy**, for example `my-observations.json`, or use your earlier
same-package run sheet. Each case supports:

```json
{
  "id": "cancel-selected",
  "status": "NOT_RUN",
  "observedAt": null,
  "observation": null,
  "evidence": []
}
```

Use PASS, FAIL, BLOCKED or NOT_RUN based on what was observed. Supply actual
ISO-8601 UTC times when retained (for example, an observed timestamp ending
in `Z`), not the collector's new time for an older event. Evidence entries are
the exact filenames of explicitly selected, already sanitized screenshots or
diagnostics. Include the approved `packageSha256` at the top of the JSON.

For a new observations copy and an explicitly chosen screenshot:

```powershell
& .\collect-windows-attachment-evidence.ps1 -SeparateTestAccount `
  -ObservationsFile .\my-observations.json `
  -EvidenceFiles .\picker.png
```

These filenames are operator-created inputs, not files claimed to exist in the
kit. To select several evidence files, use a PowerShell array with their actual
paths. The collector records their names, sizes and SHA-256 values, not their
contents. It does not copy or upload evidence. The report binds the exact
observation-file snapshot, preserves supplied observation times and keeps
operator-reported PASS separate from verified outcomes. Evidence references
without corresponding selected files are refused.

Return the selected evidence separately for review. Do not select broad logs,
credentials, keys, customer data or files with private names/paths. Only explicit
PNG/JPG/WEBP/JSON/TXT inputs are accepted (20 files, 25 MiB each).

## What still needs native evidence

All acceptance cases remain NOT_RUN in the collector's verified-case list.
Imported observations have a separate PENDING_REVIEW status. Overall acceptance
remains NOT_ACCEPTED; the collector never approves a case.

The native picker, selection/cancellation, Unicode display, Remove and actual
close/reopen need Windows observations. Denial without inference, exact selected
content at the approved model boundary and loaded worker provenance need narrowly
scoped native diagnostics. A model answer, static worker hash or source fixture
does not replace those observations. Reconcile the returned records using
`LSOA_WINDOWS_ATTACHMENT_QA.md`; mark unavailable evidence honestly.

## Maintainer tests and verification boundary

```sh
node --test desktop/lsoa-agent/test/windows-attachment-collector.test.mjs
```

Tests use disposable synthetic ZIPs and a controlled loopback HTTP fixture.
They check drift/missing/extra files, path and origin rejection, evidence
binding, metadata-only requests, response bounds, redirect refusal and honest
result states. They are not physical Windows acceptance.

The collector uses PowerShell 5.1-compatible syntax. Source/runtime checks on
PowerShell 7 in Linux do not establish actual Windows PowerShell 5.1 or native
application acceptance; the returned Windows collector report remains required.
