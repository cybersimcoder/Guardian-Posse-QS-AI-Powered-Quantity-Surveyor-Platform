# Dependency-content refusal — public-byte comparison and bounded repair scope

**Disposition: investigation only; no exception, removal or execution approval.**

The Mac's read-only inspection scanned 38,399 files / 340,269,266 bytes.
It returned 15 flagged files, zero unfollowed links and no finding truncation.
Its receipt graph matched the stopped observation. These are current local
file observations, not a historically sealed deployment inventory.

## Public provenance comparison

All **15 file sizes and SHA-256 hashes**, and their **eight package manifests**,
matched the exact public npm package versions. Each downloaded archive's SHA-512
was verified against that version's public registry integrity field. No vendor
code, fixture or binary was executed. Raw contents and key bodies were not
printed or retained.

See [retained metadata](evidence/public-dependency-marker-provenance.json) for
the operator-upload hash, exact file/package pins and eight public archive URLs.
Registry integrity is not a publisher signature, a separately verified original
lockfile pin, host attestation, credential-validity test or native acceptance.
No conclusion that the entire deployment is secret-free follows from this.

## Not all 15 matches have the same disposition

| Public-file context | Files | Finding |
| --- | ---: | --- |
| Azure, Google Storage and Twilio source/declaration comments | 10 | Header examples in comments, without complete PEM-shaped bodies. |
| `gtoken/README.md` | 1 | Documentation marker; no complete PEM-shaped block. Markdown was treated as documentation, not executable TypeScript. |
| `jose/dist/webapi/key/import.js` | 1 | String literal containing only the PEM header delimiter. |
| libvips Darwin ARM64 native library | 1 | The sole private-header match is a NUL-terminated delimiter-only string in a public Mach-O binary. This is not binary execution or ABI qualification. |
| Clerk `dist/fixtures/index.d.ts` | 1 | **Decoded string literal contains a PEM-shaped private-key fixture string.** |
| ImapFlow `test/fixtures/test-tls.js` | 1 | **Decoded string literal contains a PEM-shaped private-key fixture string.** |

Source-token review used the workspace's TypeScript 5.9.3 lexer on public text,
without evaluating imports, source statements or fixture values. All 19 public
header occurrences across the 15 files were accounted for. Fixture string
escaping was decoded locally without printing its value. PEM shape is not a
cryptographic key-validity determination.

The Mac's coarse `HEADER_AND_FOOTER_WITHOUT_PEM_SHAPED_BODY` category describes
raw file bytes. It does **not** exclude a PEM-shaped body inside an escaped
JavaScript/TypeScript string. Never promote that diagnostic category into a
permissive content policy.

## Proposed next review boundary — not implemented or approved

1. Prepare one coherent source-only repair candidate and regression suite for
   all 15 dispositions before proposing another Mac attempt.
2. For the 13 non-fixture marker files, consider only exact path, package version,
   manifest, size and full-file hash bindings. Keep unknown/changed matches
   denied; never exempt all dependencies, extensions, declarations or binaries.
3. Keep the two fixture-bearing files blocked. First examine public package
   exports/imports and retained app use to determine whether either can be
   omitted from a fresh production copy without breaking the selected runtime.
   Exported declarations and fixture paths are not automatically removable.
4. Any proposed omission needs its own immutable input/output transformation
   record, exact bytes, dependency-use evidence, and explicit approval. Do not
   delete or rewrite the source, retained builds, consumed attempts or vendor
   files in the working Hub. No generic test-directory pruning.
5. Keep the historical strict procedure reproducible. New maintained source
   must not silently regenerate or overwrite an already reviewed procedure.
6. Require regressions for real versus delimiter-only material, escaped fixture
   strings, appended/new headers, changed package or file hashes, wrong paths,
   binary constants and rejection without an exact active policy. Tests must
   use synthetic non-credential fixtures and never export PEM bodies.
7. Retain this finding and subsequent repair/verification evidence for the final
   PR. No new native preparation, install, signing or publication is authorized.
