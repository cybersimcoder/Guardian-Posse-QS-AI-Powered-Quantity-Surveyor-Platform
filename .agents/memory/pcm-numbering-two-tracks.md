---
name: Dual PCM numbering tracks
description: patent.ts and pcmTestbed.ts keep independent PCM roman-numeral and patent-ID sequences that can silently collide when adding a new PCM invention.
---

`artifacts/atombeam-grid/src/lib/patent.ts` maintains a sequential `PATENT_N` / "Invention #N" doc-comment track, each entry optionally naming a PCM roman numeral (e.g. "PCM-XXXII") in its header.

`artifacts/atombeam-grid/src/lib/pcmTestbed.ts` independently maintains its own PCM roman-numeral sequence (`pcmId: "PCM-XXXIII"`, etc.) plus a separate `GP-NP-N` patent-ID field on each test card — and this file's roman numerals do NOT always match patent.ts's numbering at the same point in time (both sequences advance independently as different sessions add inventions to one file without checking the other).

**Why:** a session added two new inventions to `lib/neurpac-pcm` and registered them in `patent.ts` as PCM-XXXIII and PCM-XXXIV without checking `pcmTestbed.ts`, which had already claimed those exact roman numerals (and GP-NP-53/54/55) for three unrelated, already-implemented inventions (GTWA, GPSR, RAQF). The collision wasn't caught until a later pass cross-referenced both files.

**How to apply:** before minting a new PCM roman numeral or patent number, grep for the target numeral/number in BOTH `patent.ts` and `pcmTestbed.ts` (and any other file with a hand-maintained portfolio list — see `verigate-integration-copy-reconciliation.md`) to find the actual next-free value, not just the highest number in the file you're editing.

When wiring a new PCM card into `pcmTestbed.ts`/`NeurPacTestbed.tsx`, the running total (`PCM_LABELS`, `Array(N).fill(null)`, header text, `PCM_RUNNERS.length`) is the count of entries actually in `PCM_RUNNERS`, NOT `highestRomanNumeral - I + 1` — earlier PCM-XXXIII/XXXIV/XXXV entries already existed alongside gaps, so appending PCM-XXXVI/XXXVII made the true total 37, not 34. Always derive the count from `PCM_RUNNERS.length`/grep, never assume the roman-numeral range is contiguous.

`pcmTestbed.ts` (atombeam-grid) can only import from `@workspace/neurpac-pcm` — it has no direct `@noble/post-quantum` dependency in its own `node_modules` (pnpm doesn't hoist it there). Any PCM card needing raw ML-DSA-65 keygen must call a thin re-export from the lib package (e.g. `generatePlpcKeypair()`), not `ml_dsa65.keygen()` directly, or `tsc` fails with a module-not-found on `@noble/post-quantum/ml-dsa.js`.
