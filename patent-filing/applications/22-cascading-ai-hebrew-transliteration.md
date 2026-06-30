# Non-Provisional Utility Application Packet — #22 Multi-Provider Cascading AI Biblical-Hebrew Transliteration

> Source disclosure: `inventions/22-cascading-ai-hebrew-transliteration.md`. Honesty rules per
> `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.
>
> **Scope note.** Named third-party models are identified factually as interchangeable providers, not
> endorsed or required. Claim only the specific applied combination (cascade + per-stage Hebrew
> validation gate + low-temperature reproducibility + guaranteed deterministic fallback), never the
> isolated primitives (an LLM API call, a dictionary lookup, retry/failover, character-class
> validation, a phoneme map, low-temperature sampling).

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted (descriptions provided; generated line art in `22-cascading-ai-hebrew-transliteration-drawings.pdf`)
- [ ] PART C ADS entered (PTO/AIA/14)
- [ ] PTO/AIA/01 declaration signed (title matches PART A)
- [ ] Entity status decided (micro vs small — see filing-kit/micro-entity-and-fees.md)
- [ ] PART E references searched + filed as IDS
- [ ] Fees paid; receipt saved; STATUS.md updated
- [ ] **§102(b) note:** confirm first public-disclosure date and file within 12 months.

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED METHOD FOR CONVERTING AN ENGLISH WORD OR PHRASE INTO A BIBLICAL HEBREW CONSONANT STRING FOR EQUIDISTANT-LETTER-SEQUENCE SEARCH BY A DICTIONARY-THEN-MULTI-PROVIDER-AI-THEN-RULE-BASED CASCADE WITH A HEBREW CONSONANT-CLASS VALIDATION GATE BETWEEN STAGES AND LOW-TEMPERATURE REPRODUCIBILITY

### Cross-Reference to Related Applications
Not applicable. *(May cross-reference related ELS applications #19–#21; if a provisional is filed
first, add the § 119(e) benefit claim.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to generating Biblical Hebrew search terms for equidistant
letter sequence (ELS) analysis by transliterating English input into Hebrew consonants.

**The problem.** ELS search requires Hebrew input. Static dictionaries fail on novel terms; a
single-AI converter is vulnerable to provider outages, weak ancient-language coverage, and
hallucinated non-Hebrew output. No prior system combined a multi-provider AI cascade with per-stage
Hebrew validation and a guaranteed rule-based fallback for Biblical Hebrew transliteration.

### Brief Summary of the Invention

An input English word or phrase is first looked up in a pre-compiled dictionary of Biblical Hebrew
term mappings and returned on an exact match. On a miss, the input is submitted to a first AI
language-model provider configured with a Biblical-Hebrew-expertise system prompt requesting
consonant-only Hebrew output; the output is validated to contain only Unicode Hebrew consonants, and
returned if valid. On failure or invalid output, the input is submitted to one or more additional AI
providers in sequence under the same validation. If all AI providers fail or return invalid output, a
deterministic phoneme-to-Hebrew-consonant mapping produces a guaranteed-valid Hebrew string. Each AI
provider is queried at a sampling temperature at or below a low threshold so identical input yields
identical output, preserving search reproducibility. The first valid Hebrew consonant string produced
by any stage is returned. The technical effect is robust, reproducible, always-valid Biblical Hebrew
term generation that tolerates provider outages and suppresses non-Hebrew hallucinations.

### Brief Description of the Several Views of the Drawing
- FIG. 1 — Cascade pipeline: Layer 0 exact dictionary → Layer 1 AI providers in sequence (each with a
  Hebrew-validity gate) → Layer 2 deterministic rule-based fallback → valid Hebrew output
  (U+05D0–U+05EA).
- FIG. 2 — Per-stage validation + failover: each AI output validated as Hebrew-only; on
  fail/invalid → next provider; temperature ≤ threshold for reproducibility.
- FIG. 3 — Deterministic rule-based phoneme→Hebrew-consonant mapping (always-valid fallback).
- FIG. 4 — Enterprise analysis mode: query multiple providers; return primary result, per-provider
  confidence, providers queried, and phonetic breakdown.

### Detailed Description of the Invention

*Layer 0 — exact dictionary.* An O(1) lookup against a pre-compiled map of Biblical names and
research terms returns the most authoritative spelling immediately on a hit.

*Layer 1 — multi-provider AI cascade.* On a miss the input is sent to AI providers in sequence (for
example a Google generative model, an OpenAI GPT-series model, a retrieval-augmented provider, and an
Anthropic Claude-series model), each receiving an identical system prompt establishing Biblical
Hebrew phonology/orthography expertise and requesting consonant-only output. Each provider's output
passes the validation gate before acceptance.

*Validation gate.* Output is accepted only if it consists exclusively of Unicode Hebrew consonants
(U+05D0–U+05EA); empty strings, Latin characters, punctuation, and explanatory prose are rejected,
preventing hallucinated non-Hebrew from propagating into search.

*Low-temperature reproducibility.* Each AI provider is queried at temperature at or below a low
threshold so identical input produces identical Hebrew output across calls — a deliberate,
application-specific constraint that keeps ELS searches reproducible.

*Layer 2 — deterministic fallback.* A phoneme-to-consonant map (vowels → aleph; b/v → bet; … ; sh →
shin; with positional choices for t and s) always yields a valid Hebrew string even when every AI
provider is unavailable.

*Enterprise analysis mode.* A secondary mode queries multiple providers and returns a structured
record: the recommended Hebrew result, a per-provider confidence, the set of providers successfully
queried, and a phonetic breakdown.

### Claims

1. A computer-implemented method for converting an English-language word or phrase into a Biblical
   Hebrew consonant string for use as a search term in equidistant-letter-sequence analysis,
   comprising: performing an exact-match lookup of the input against a pre-compiled dictionary of
   Biblical Hebrew term mappings; if no exact match is found, submitting the input to a first AI
   language-model provider with a system prompt specifying Biblical Hebrew phonology and orthography
   and requesting consonant-only Hebrew output; validating the first provider's output to confirm it
   contains only Unicode Hebrew consonants; if the first provider's output fails validation,
   submitting the input to at least one additional AI language-model provider in sequence under the
   same validation; if all AI providers fail or return invalid output, applying a deterministic
   phoneme-to-Hebrew-consonant mapping to produce a valid Hebrew string; and returning the first
   valid Hebrew consonant string produced by any stage.
2. The method of claim 1, wherein each AI language-model provider is queried at a sampling
   temperature at or below a low threshold, whereby identical input produces identical output.
3. The method of claim 1, wherein the system prompt provided to each AI provider specifies Biblical
   Hebrew phonology, traditional transliteration practice, consonant-only output without vowel
   diacritics, and etymological accuracy for known Biblical names.
4. The method of claim 1, wherein validating an AI provider's output comprises confirming the
   returned string consists exclusively of Unicode characters in the range U+05D0 through U+05EA.
5. The method of claim 1, wherein the plurality of AI language-model providers includes at least two
   of: a Google generative model, an OpenAI GPT-series model, an Anthropic Claude-series model, and a
   retrieval-augmented provider.
6. The method of claim 1, wherein the deterministic phoneme-to-Hebrew-consonant mapping selects among
   alternative consonants for a phoneme based on the phoneme's position within the input.
7. The method of claim 1, further comprising querying a plurality of AI providers and returning a
   structured analysis record comprising the recommended Hebrew transliteration, a confidence score
   per provider, and the set of providers successfully queried.
8. The method of claim 1, wherein the exact-match dictionary lookup is performed in constant time and
   returns before any AI provider is queried.
9. The method of claim 1, wherein the returned Hebrew consonant string is supplied as a search term
   to an equidistant-letter-sequence search over a Hebrew corpus.
10. A system comprising one or more processors and memory storing instructions that, when executed,
    cause the system to perform the method of claim 1, including the per-stage validation gate of
    claim 4 and the deterministic fallback.
11. A non-transitory computer-readable medium storing instructions that, when executed, cause
    performance of the method of claim 1.

---

## PART B — DRAWINGS (descriptions; generated line art accompanies this packet)
FIG. 1 dictionary→multi-AI→rule-based cascade; FIG. 2 per-stage Hebrew-validity gate and failover;
FIG. 3 deterministic phoneme→consonant fallback; FIG. 4 enterprise multi-provider analysis record.
Total sheets: 4. Suggested publication figure: FIG. 1. *(Black-and-white line art generated to
`22-cascading-ai-hebrew-transliteration-drawings.pdf`.)*

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- Title: *(= PART A title)*
- Inventor: James Michael Collins ("Kojie"), residence/mailing TODO
- Applicant: inventor (or Guardian Posse, LLC if assignment executed — see filing-kit)
- Attorney docket no.: `GP-NP-22`
- Domestic benefit: none unless a provisional is filed first (then 63/XXX,XXX, date)
- Drawing sheets: 4 · Suggested figure for publication: FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*
- **§101 eligibility:** moderate. Anchor to the concrete cascade with a character-class validation
  gate between stages, a deterministic always-valid fallback, and low-temperature reproducibility — a
  specific multi-system pipeline, not the abstract idea of "translating words."
- **§103 Graham analysis:** (1) scope/content — machine transliteration, calling an LLM via API,
  dictionary lookup, retry/failover, output validation, deterministic phoneme maps; (2) differences —
  a dictionary→multi-provider-AI→rule-based cascade with a Hebrew consonant-class gate at every stage,
  reproducibility-driven low temperature, and a guaranteed-valid fallback purpose-built for Biblical
  Hebrew ELS terms; (3) ordinary skill — an NLP/software engineer; (4) secondary considerations —
  none established to date.
- **Why non-obvious (KSR-proof):** chaining heterogeneous providers behind a domain-specific
  validity gate with a deterministic safety net, tuned for cross-call reproducibility, is a
  non-predictable combination beyond ordinary failover.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own search)
- Machine-transliteration and grapheme-to-phoneme literature — NPL.
- Large-language-model API ensembling / fallback-chain patents and NPL.
- Output validation / constrained-decoding for LLMs — NPL.
- Rule-based Hebrew transliteration references — NPL.
- Applicant's own public disclosures of the platform (mark § 102(b) date; copy attached).
