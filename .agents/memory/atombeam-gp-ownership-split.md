---
name: AtomBeam vs Guardian Posse ownership split
description: Which company owns which tech in the atombeam-grid artifact narrative — check before writing any copy that names both.
---

AtomBeam owns: the NeurPac compaction codec, the SDK, the codebook/Codebook loader, "Data-as-Codewords," and all compaction performance figures (e.g. "4× bandwidth", "~75% reduction").

Guardian Posse owns: VeriGate (the verification/relay layer), audit trails, compliance tooling, tokenization, and the surrounding team/brand narrative. Guardian Posse has NO claim to the codec/SDK/codebook/compaction tech itself.

**Why:** the site had accumulated many phrasings like "Guardian Posse's SDK/codec/codebook/compaction" and "Guardian Posse provides the SDK" across ~15 files (components + pages + lib/patent.ts docstrings), which is a factual misattribution the user explicitly corrected twice.

**How to apply:** when editing or adding copy that names both companies, grep for `Guardian Posse.{0,25}(compaction|codec|SDK|codebook|compacts)` across `artifacts/atombeam-grid/src` — any hit needs to become "AtomBeam" (watch for HTML-entity apostrophes: `&apos;s`, `&rsquo;s`, and curly `’s`, not just straight `'s`). Phrases like "Guardian Posse patent estate" or "Guardian Posse's streams eligible for verified verdict" are fine — those are about GP's own patents/VeriGate output, not the codec.
