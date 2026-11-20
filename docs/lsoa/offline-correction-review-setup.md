# Guardian Posse offline correction review: setup

This ZIP is a source-only review tool, not a Mac application installer.
Nothing is installed, launched at startup, or connected to the governance
ledger. The archive deliberately excludes private keys, original Mac run files,
customer evidence and CUI. The SpiderClaw baseline needs no external evidence.

1. **Extract the complete ZIP** with Archive Utility. Do not move the main
   script out of `scripts/training`: it loads two companion files from there.
   Open Terminal in the extracted `guardian-posse-offline-correction-review`
   folder, then run `node --version`. Use Node.js 22 or later.
2. **Check the extracted files.** From the extracted folder on macOS:
   `shasum -a 256 -c SHA256SUMS`. These are byte-integrity checks, not a
   publisher signature. Compare the ZIP checksum with the value supplied
   separately by the workspace custodian.
3. **Confirm the keys and workspace.** Use an independently trusted
   workspace fingerprint from the custodian. An encrypted or wrong-type
   PEM is not supported by this CLI. Keep private keys in a controlled
   directory; macOS/Linux private key files must not be readable by other
   users (`chmod 600` on the applicable private files only).

   ```sh
   node scripts/training/jacob-correction-review.cjs preflight \
     "$WORKSPACE_MANIFEST" "$TRUSTED_WORKSPACE_ID" "$WORKSPACE_KEY"
   ```

   The reviewer can add `"$REVIEWER_KEY"` as the last argument to validate
   their separate signing key too. Preflight writes no decision and does
   not verify an installed runtime.
4. **Run the intended review.** See the [SpiderClaw instructions](docs/governance/spiderclaw-correction-baseline.md)
   for the synthetic case, or the [Jacob instructions](docs/lsoa/jacob-correction-pilot.md)
   for the exact two original files, which the custodian supplies separately.
   If you opened this document from the repository instead of the ZIP, those
   files are under `docs/governance` and `docs/lsoa` at the project root.
