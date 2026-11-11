# LSOA Spreadsheet Workspace — Apple Silicon package handoff

## Classification

The workspace-built Mac ARM64 ZIP is **unsigned QA only**, not a production
release. It includes the native application and the local Spreadsheet Workspace.
It does not include Ollama, a model, a training corpus, a customer workbook, keys,
or customer data. Checksums detect changed bytes; they are not signatures.

Preserve your working installation and `~/.lsoa` before replacing anything.
Do not overwrite or delete its state, keys, enrollment, receipts, configuration,
or model files. Use a separate test Mac or OS account first. Keep the prior
application available for recovery. Do not run old and new application instances
against the same state store. Do not disable Gatekeeper to make QA look accepted.
If the test machine refuses unsigned code, use the established Apple signing
process to create an accepted test build.

## Files

- Native QA ZIP: `desktop/lsoa-agent/release/GuardianPosse-LSOA-0.1.0-mac-arm64.zip`
- Exact archive checksum: `desktop/lsoa-agent/release/MAC-SHA256SUMS.txt`
- Native application: `Guardian Posse LSOA.app`
- QA source-parity checker: `desktop/lsoa-agent/scripts/repack-macos-qa.py`
- Native payload checker: `desktop/lsoa-agent/scripts/check-macos-payload.py`
- Signed release acceptance: `desktop/lsoa-agent/scripts/smoke-macos-release.sh`

On the Mac, verify the ZIP's SHA-256 against the supplied checksum **before**
extracting it. A matching checksum is only byte integrity, not Apple acceptance.

### Downloading the numbered transport parts

The attachment service cannot accept the complete native ZIP because it exceeds
100 MiB. Download both numbered transport ZIPs into a new, empty folder and
extract both. They contain `GuardianPosse-LSOA-0.1.0-mac-arm64.zip.part1` and
`GuardianPosse-LSOA-0.1.0-mac-arm64.zip.part2`. These are not standalone apps.
Reassemble them **in that order** from Terminal in the same folder:

```bash
bash <<'ASSEMBLE'
set -eC
archive=GuardianPosse-LSOA-0.1.0-mac-arm64.zip
expected=61e772fa82eab289b766f1b2fabf6aa5d1d26b77afc5013846175c290c445a30
cat "$archive.part1" "$archive.part2" > "$archive"
printf '%s  %s\n' "$expected" "$archive" | shasum -a 256 -c -
ASSEMBLE
```

The command refuses to overwrite an existing output ZIP. Expect an `OK` checksum
result before extracting the reconstructed app archive. A failed or interrupted
assembly is not an installable package. Transport splitting does not change the
canonical app ZIP, its hash, or its unsigned classification.

## Test sequence on a separate Apple Silicon Mac

Use a synthetic workbook first, never confidential production data.

1. Confirm the installed app launches, the usual governed ledger works, and the
   **Local Spreadsheet Workspace** is visible.
2. Choose a CSV with the following data:

   ```csv
   Invoice,Amount,Customer
   A,10,Alpha
   B,20,Beta
   A,,Alpha
   ```

3. Confirm the sheet is `CSV`, cells show their actual addresses, and the captured
   SHA-256 is displayed. Sum column `B`: expect `30`, two numeric cells and one
   excluded blank. Find missing values in `B`: expect `B4`. Find duplicates in
   `A`: expect `A2` and `A4`. Row 1 is treated as the header.
4. Repeat selection with an `.xlsx` file. Formula results are cached only.
   Deterministic checks on formula-bearing columns must fail explicitly.
   Macros and `.xlsm`/`.xls` are unsupported; no formulas or macros execute.
5. Configure the existing **loopback** Ollama model. Ask a question supported by
   the selected sheet. Expect valid supplied-cell citations, partial-coverage
   disclosure, and a human-review notice. The model must not manufacture a source
   citation. Missing Ollama must produce a clear failure, not a cloud fallback.
6. Enable the file watch, modify the selected file externally, and wait up to
   30 seconds. Expect a stale alert and blocked questions. Reselect the same file
   to approve a new baseline. With watch off, modify the file and ask again:
   the direct byte recheck must still block the question.
7. Remove or make the source unavailable. Expect a visible gap and blocked
   questions, never a healthy status inferred from the last successful read.
8. Clear during a model question. The answer must not appear afterward. Pause
   governance or revoke a spreadsheet skill: monitoring must stop, and governed
   action admission must respect the policy.
9. Quit and relaunch. Workbook selection and raw cells must not reappear from
   browser storage or a new raw-workbook retention store. Confirm existing
   training, recruiting, Nucleus, and host Overwatch paths still work.
10. Record the exact archive hash, app/runtime versions, machine architecture,
    test date, pass/fail observations, and any missing evidence. Test results
    must not be inferred from compilation or source-only tests.

Workbook questions and selected-file monitoring do **not** train a model,
certify compliance, authorize spreadsheet changes, or qualify PCM4/SpiderClaw
enforcement on physical equipment.

## Production acceptance — existing native signing process

Use the same reviewed source and lockfile in the established Apple-native build
and signing process. Do not introduce replacement signing keys in Replit.

### Selected GitHub handoff

The selected process is `.github/workflows/release-lsoa-agent.yml` in the private
`cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform` repository.
The workflow was verified active through the connected GitHub API. That does
not establish that its default branch contains the updated spreadsheet source,
or that Apple secrets are complete and valid.

Stage the exact reviewed source and lockfile on an isolated review branch before
running the workflow. Do not build the older default branch, update it in place,
create a release tag, or publish as part of QA. Workflow changes and source
staging still require review; this workspace edit does not update GitHub.

For an approved manual signing test, use:

- Ref: the verified review branch containing this source.
- `target`: `macos`.
- `allow_unsigned`: `false`.

Missing signing configuration must fail, not fall back to an unsigned build.
With complete existing Apple configuration, the manual job performs the native
tests, packages, verifies source parity, codesign, Gatekeeper and notarization,
and uploads the ZIP, DMG, checksums and smoke instructions as Actions artifacts.
It does **not** publish a GitHub release, register production trust, or verify
the interactive GUI on a clean Mac. Production registry comparison remains
mandatory for tags, but is intentionally not applied to manual test artifacts.
The unsigned QA digest is not a valid expectation for newly signed bytes.

The Linux and Windows jobs retain their existing gates. They run for every
release tag or an explicit manual `target=all`, not for the default Mac-only QA.

### Remaining production acceptance

1. Run `pnpm install --frozen-lockfile`, the native tests, and the normal native
   build. The spreadsheet worker bundle is part of `build:main`.
2. Build the ARM64 release with `pnpm --filter @workspace/lsoa-agent run dist:mac`
   under the existing signing/notarization process. Packaging never publishes
   automatically. No signed release has been produced by the Linux workspace.
3. Verify payload/source parity with:

   ```bash
   python3 desktop/lsoa-agent/scripts/check-macos-payload.py \
     --app "/path/to/Guardian Posse LSOA.app"
   ```

   Substitute the actual built app path. This verifies payload bytes and ARM64,
   not Apple signatures or notarization.
4. Run the existing strict acceptance script on the actual signed build:

   ```bash
   bash desktop/lsoa-agent/scripts/smoke-macos-release.sh \
     "/path/to/Guardian Posse LSOA.app"
   ```

   It requires macOS, ARM64, valid codesign, Gatekeeper acceptance, and a valid
   notarization ticket before launch. A skipped launch is not the full on-Mac
   acceptance test. Never weaken these checks to admit the unsigned QA archive.
5. Complete the spreadsheet test sequence and recovery test on the accepted
   native build. Retain the actual observations.
6. Hash the **final signed/notarized** delivered ZIP/DMG and register those bytes
   through the approved release process. Signing/notarization changes the bytes:
   the unsigned QA digest must not be reused for a signed archive.
7. Preserve the separate release/payload signature authority where required.
   Apple acceptance does not supply an independent Ed25519 delivery signature.
8. Keep the release unpublished until all required approvals are satisfied.

The existing tagged workflow remains fail-closed on its package registry hash
check. The repository's LSOA Mac hash records the unsigned QA archive. A newly
signed archive cannot pass that check using the QA digest; the established
release process must register its exact final bytes before tagged publication.
Repeated signing can change bytes again: production promotion must use the
approved immutable signed artifact, not assume a fresh tagged rebuild will
reproduce a previously approved digest. That promotion step is not implemented
or accepted by these manual-QA changes; the existing tag gate remains blocking.
Do not silently replace that requirement with a self-issued “production ready”
receipt. Manual unsigned CI builds require explicit `allow_unsigned=true`;
tagged releases never permit that fallback.
