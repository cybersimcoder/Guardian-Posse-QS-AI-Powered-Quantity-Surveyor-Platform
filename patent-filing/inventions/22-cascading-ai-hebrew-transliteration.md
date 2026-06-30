# Invention Disclosure #22 — Multi-Provider Cascading AI Transliteration Pipeline for Biblical Hebrew

> Source-of-truth disclosure. The filing packet in
> `applications/22-cascading-ai-hebrew-transliteration.md` is derived from this. Honesty rules per
> `applications/_TEMPLATE.md`: claim only the specific applied combination, never the classical
> primitives (calling an LLM API, dictionary lookup, retry/failover, output validation by character
> class, deterministic phoneme→letter mapping, low-temperature sampling in isolation); never
> fabricate numbers; the named third-party models are identified factually as interchangeable
> providers, not endorsed or required.

## Inventor / assignee
- Inventor: James "Kojie" Collins (kojie@kojie.works) — same inventor of record as the portfolio.
- Assignee: Guardian Posse, LLC (Code Witness Academy).
- Conception / reduction-to-practice: TODO — corroborate from repository history (do not invent).
- Status: pre-filing draft; provisional to be filed (`../STATUS.md`); `preparing`, not "Patent
  Pending".

## Field
Converting arbitrary English words/phrases into phonologically authentic Biblical Hebrew consonant
strings (ketiv, no nikud) suitable as ELS search terms, robustly across model outages.

## The problem
ELS search requires Hebrew input. Static dictionaries fail on novel terms; a single-AI converter is
vulnerable to outages, weak ancient-language coverage, and hallucinated non-Hebrew output. No prior
system combined a multi-provider AI cascade with per-stage Hebrew validation and a guaranteed
rule-based fallback for Biblical Hebrew transliteration.

## The construction

### Layered cascade with validation gate at each stage
```
Layer 0  Exact dictionary (O(1) lookup of known Biblical names/terms) → return on hit
Layer 1  AI providers in sequence (e.g. Gemini → GPT-4o → Perplexity → Claude), each at
         temperature ≤ 0.1; each output passed through the Hebrew-validity gate → return if valid
Layer 2  Deterministic rule-based phoneme→Hebrew-consonant mapping → guaranteed-valid Hebrew
```
The first valid Hebrew consonant string produced by any layer is returned.

### Hebrew validity gate
At each AI layer the output is accepted only if it consists exclusively of Unicode Hebrew
consonants (U+05D0–U+05EA); empty strings, Latin text, punctuation, and explanatory prose are
rejected, preventing hallucinated non-Hebrew from propagating into search.

### Reproducibility by low temperature
All AI providers are queried at temperature ≤ 0.1 so identical English input yields identical
Hebrew output across calls — search reproducibility is a deliberate, application-specific design
constraint, not a generic LLM call.

### Guaranteed fallback
A deterministic phoneme→consonant map (vowels→א, b/v→ב, …, sh→ש, etc., with positional choices for
t and s) always yields valid Hebrew even if every AI provider is unavailable.

### Enterprise analysis mode
A secondary mode queries multiple providers and returns a structured record: the primary Hebrew
result, a per-provider confidence, the set of providers successfully queried, and a phonetic
breakdown.

## What is claimed (vs. prior art)
The specific applied combination: a dictionary→multi-provider-AI→rule-based **cascade with a Hebrew
consonant-class validation gate between every stage**, low-temperature reproducibility, and a
deterministic always-valid Hebrew fallback, purpose-built for Biblical Hebrew ELS term generation;
plus the multi-provider analysis record. **Not** claimed: LLM API calls, dictionary lookup,
retry/failover, character-class validation, deterministic phoneme mapping, or low-temperature
sampling each on its own.
