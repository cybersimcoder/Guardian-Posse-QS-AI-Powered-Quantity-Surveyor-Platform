---
name: AtomBeam AI-claims reframe boundary
description: How to scope "pull back AI references" lawyer-driven edits on the AtomBeam/Energration (and sibling) marketing artifacts under the STRICT HONESTY ethos.
---

When lawyer feedback asks to pull AI/ML capability claims "back to licensing + integration," REFRAME the *claims* but KEEP factual identifiers — stripping them would itself create inaccuracy (a different legal risk).

**Reframe (claims/marketing):** AtomBeam's own AI/ML capability + performance copy → neutral "codebook compaction / data infrastructure / licensing + integration" language. This includes SEO/OG/Twitter meta + JSON-LD in `index.html` (externally indexed — easy to miss), not just visible body copy.

**Keep (factual identifiers):**
- Real third-party company names (e.g. "Shield AI").
- Family/product brand names: "Verified AI Systems", "Verified Legal AI". Renaming these ripples across ALL sibling artifacts (headers, footers, cross-links) = a separate, larger task — flag to the user, don't do it unprompted.
- USPTO patent-family text ("Neural Network Compression", VQ-VAE/LSTM/inference, "ML-generated codebooks" patent gists) — these describe real filings; altering them misrepresents the IP.
- VeriGate's "no-LLM / deterministic / no model inference on the hot path" disclaimers — these SUPPORT the pull-back direction; keep them.

**Why:** STRICT HONESTY brand. The goal is removing overstated capability claims, not erasing true facts. A reframe that makes a true patent/brand statement false trades one legal exposure for another.

**How to apply:** grep the whole artifact for `\bA\.?I\b|LLM|machine learning|\bML\b|inference|neural` AND check `index.html` metadata/JSON-LD. After edits, run architect review — it caught the index.html/OG/JSON-LD misses on the first pass.
