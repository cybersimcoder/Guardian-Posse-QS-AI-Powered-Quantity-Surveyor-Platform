---
name: Live legal-engine output in a marketing section
description: Honesty rules for rendering REAL Verified Legal AI runs (general-law answers) inside a product/marketing page.
---

# Rendering REAL Verified Legal AI output in a marketing section

The atombeam-grid "Legal Posture" section now renders REAL engine output (live Gemini path,
source "ai") snapshotted to JSON, not authored verdicts. The engine is auth-gated and built for
case-law questions, so per-visitor calls are impossible — instead a one-off runner calls runGemini()
server-side on a few GENERAL questions of law and writes runId/inputHash/outputHash/agents/
citations/caveats/calibration/grounding to a JSON file the component imports.

**The load-bearing honesty boundary:** the engine answered GENERAL law (e.g. "are issued patents
public records?"). It did NOT verify the product's specific patents, programs, or figures. Every
mapping from a general-law answer to this offering must be a clearly-labelled AUTHORED panel
("Application to this offering · authored mapping (not engine output)"), kept visually separate from
the engine-output panels.

**Disclosures the architect review requires (all must be present, not buried):**
- A persistent "General question of law" micro-label on every engine verdict chip — a bare
  "Verified · 87%" reads as verification of the company's specifics.
- Confidence shown as **raw → calibrated**, never calibrated-only. Platt calibration can RAISE the
  raw score (e.g. raw 65% → cal 97% on a flagged/caveated answer); emphasizing the calibrated
  headline overstates certainty. State "calibration may raise or lower the raw score."
- Verdict reflects agent FLAGS, not confidence alone (a flag caps the verdict at Caveated regardless
  of a high calibrated number).
- Citations are model-identified and UNGROUNDED (grounding.used=false, groundedCitationCount=0) —
  label them "not grounded to the corpus", never imply knowledgebase grounding.
- The verify agents flagged & removed cases the drafting model fabricated; framing this as the audit
  "working" is honest ONLY if you also keep visible that the underlying draft hallucinated.
- Scope a "Verified" patent verdict to existence/issuance/assignment of public USPTO records only;
  validity/infringement/FTO are reserved to counsel. Keep "not legal advice" explicit.
- "Exactly what it returned" claims must be scoped to the engine-output panels, since authored
  application notes and authored authority lists sit adjacent.

**Why:** The architect honesty review fails this section whenever (a) a general-law verdict reads as
verification of company specifics, or (b) calibrated-only confidence overstates certainty on a
flagged answer. These are the two recurring failure modes.

**How to apply:** Treat the bullets above as immutable acceptance criteria for any future edit to
this section, and for any other page that renders real engine output answering general questions.
Regenerate the snapshot with the api-server runner; runGemini returns {result,manifest} with
manifest.runId=randomUUID (no DB needed); use generous draft/verify timeout budgets and concise
questions or the draft JSON truncates / verify times out.
