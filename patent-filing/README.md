# Patent Filing — Guardian Posse, LLC

**Status: internal working file. NOT public-facing. NOT legal advice.**

This directory holds the raw material an attorney needs to evaluate and file
patent applications on the inventions developed in this repository. It is an
**inventor's record**, assembled by engineering to hand to counsel — it is not a
substitute for a patent attorney's prior-art search, claim drafting, or filing.

---

## How to use this folder

1. Read `STATUS.md` — the single source of truth for what stage each invention
   is at (idea → disclosure ready → filed → pending → granted).
2. Each file in `inventions/` is one candidate invention written as an
   **invention disclosure**: the problem, the actual method (with the real
   math and the exact source files that implement it), example embodiments,
   candidate claims for the attorney to refine, and an honest novelty/prior-art
   assessment.
3. Fill in every `TODO:` field (inventor legal names, conception dates,
   any public disclosures) before handing to counsel. Do **not** invent these.
4. Take the whole folder to the patent attorney. They decide what is actually
   novel and non-obvious, draft the legal claims, and file.

---

## Two things to get right before anything is published

### 1. "Patent Pending" is a legal status, not a marketing word
Under U.S. law (35 U.S.C. § 292, false marking), the phrase **"Patent Pending"
may only be used after a patent application — provisional or non-provisional —
has actually been filed** with the USPTO. Using it before a filing exists is
false marking and can carry penalties.

Because no application has been filed yet, the public sites currently display an
honest interim marker (e.g. **"Patent application in preparation"**), not
"Patent Pending". The moment the attorney files and gives you an application
number/date, flip the status in `STATUS.md` and update the per-site patent
marker config — the public badge will then correctly read "Patent Pending".

### 2. Public disclosure starts the clock
- Publicly describing, demoing, selling, or offering the invention starts a
  **12-month grace period** in the U.S. to file — and can **immediately forfeit
  rights in most other countries**, which have absolute novelty requirements.
- Committing these files to a **private** repo is not a public disclosure.
  Pushing them to a **public** repo, or publishing the math on a public site, can be.
- Log every public disclosure (talks, demos, blog posts, the live marketing
  pages that describe the math) in each invention file's "Public disclosure log"
  so the attorney can manage bar dates. **This is time-sensitive — talk to
  counsel before broadening what the public pages reveal about the methods.**

---

## Candidate inventions (see `inventions/` and `STATUS.md`)

| # | Short name | Strength (eng. opinion, not legal) |
|---|------------|-------------------------------------|
| 01 | CRTA — Codeword Round-Trip Attestation | Strongest |
| 02 | VeriGate edge attestation + Trust Score combiner | Moderate (system-level; combiner math itself is prior art) |
| 03 | Talent Scout — BEM-rubric calibrated matching | Weakest (components are prior art; combination only) |
| 04 | Verified Legal AI — replay-identity + verdict contract | Moderate |

The strength column is an **engineering** read of how much is genuinely new
versus assembled from known techniques. It is **not** a legal opinion. Only the
attorney's prior-art search can determine patentability.

> Honesty note carried over from the codebase: several of these modules contain
> source comments that deliberately disavow novelty (the Trust Score combiner is
> documented in-code as "classical — we do NOT claim to have invented it"; the
> Talent Scout scorer is documented as "no AI inside, straightforward
> keyword-weighted scoring"). Those disavowals are preserved here on purpose.
> Do not let claim drafting drift into claiming the classical building blocks
> themselves — the candidate novelty is in the specific combinations and the
> bespoke per-domain mappings, and the attorney should pressure-test even that.
