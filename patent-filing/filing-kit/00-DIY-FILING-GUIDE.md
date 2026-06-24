# DIY Non-Provisional Utility Filing Guide — all 12 inventions

**Inventor/applicant:** James Michael Collins · **Assignee (intended):** Guardian Posse, LLC
**Filing surface:** USPTO Patent Center (https://patentcenter.uspto.gov) under your USPTO.gov account.

> **This is filing-preparation assistance, not legal advice.** Nothing here is a
> substitute for a registered patent attorney/agent. You are filing *pro se*
> (representing yourself). The USPTO Pro Se Assistance Program (innovationdevelopment@uspto.gov,
> 1-866-767-3848) is free and can answer procedural questions.

---

## What "redoing all 12 as non-provisional" means

- 10 inventions (#01–#10) were, per the inventor's record, submitted as **provisional**
  applications on 2026-06-22 (application numbers not yet confirmed in `STATUS.md`).
- You are now preparing **non-provisional utility** applications under 35 U.S.C. § 111(a)
  for **all 12** inventions (#11 and #12 had no provisional).
- **Critical date math:** a non-provisional that wants the benefit of a provisional must
  be filed **within 12 months** of that provisional (35 U.S.C. § 119(e)). If the #01–#10
  provisionals were filed 2026-06-22, the non-provisionals must be filed **by 2027-06-22** (12 months later)
  to claim that earlier date. Confirm each provisional's real application number and filing
  date before relying on a benefit claim — see each packet's Cross-Reference section.
- If a provisional was *not* actually filed for a given invention, simply omit the benefit
  claim for that one; the non-provisional still stands on its own filing date. Do not assert
  a benefit claim to an application that does not exist.

---

## The five things every non-provisional needs (35 U.S.C. § 111(a); 37 CFR 1.51)

1. **Specification** — written description + claims + abstract (37 CFR 1.71–1.75). Must
   *enable* a skilled person to make and use the invention and disclose the *best mode*
   (35 U.S.C. § 112). Each packet's **PART A** is this.
2. **Drawings** — where necessary to understand the invention (35 U.S.C. § 113; 37 CFR 1.81–1.84).
   For these software/cryptography inventions, flowcharts and block diagrams are expected.
   Each packet's **PART B** lists the figures you must draft. (You draw them — black-and-white
   line art; draw.io / PowerPoint / Visio export to PDF is fine; mind the margins in 37 CFR 1.84.)
3. **Inventor's oath or declaration** — form **PTO/AIA/01** (37 CFR 1.63). See
   `declaration-and-assignment.md`.
4. **Application Data Sheet (ADS)** — form **PTO/AIA/14** (37 CFR 1.76). Strongly recommended
   and effectively required to make benefit/priority claims and to name the applicant.
   Each packet's **PART C** has the field data. See `ads-guidance.md`.
5. **Fees** — basic filing + search + examination (37 CFR 1.16). See `micro-entity-and-fees.md`.
   **Read that file before filing the 5th application — your micro-entity status changes.**

Also file, but not part of the application body:
- **Information Disclosure Statement (IDS)** — form **PTO/SB/08** + the references. Your
  *duty of candor* (37 CFR 1.56) requires disclosing prior art you know about. Each packet's
  **PART E** lists references. See `ids-and-duty-of-candor.md`.
- **Micro Entity Certification** — form **PTO/SB/15A** (gross-income basis). See fees file.
- **Assignment** (optional, recommended) — to record inventor → Guardian Posse, LLC. See
  `declaration-and-assignment.md`.

---

## Recommended order of operations (per application)

1. Finalize the **specification** (PART A) — edit the draft for accuracy; you are the inventor,
   so verify every technical statement is true and complete.
2. Draft the **drawings** (PART B).
3. Run a **prior-art search** (Patent Public Search at ppubs.uspto.gov, Google Patents,
   Google Scholar) and finalize the **IDS** reference list (PART E). This also sharpens the
   non-obviousness story (PART D).
4. Fill the **ADS** (PART C) and the **PTO/AIA/01** declaration.
5. Decide **entity status** (micro vs small) for *this* application (fees file).
6. In Patent Center: New Submission → Utility → Nonprovisional (§111(a)). Upload the
   **specification/claims/abstract as DOCX** (avoids the non-DOCX surcharge), drawings as PDF,
   ADS, declaration, micro-entity form, and IDS. Pay fees. Save the **electronic acknowledgement
   receipt** (it has your application number and filing date).
7. Record the application number and filing date back into `STATUS.md`, and flip the
   per-site `patent.ts` marker to `pending` only **after** you have that receipt.

---

## Honesty boundaries baked into these drafts (do not remove)

- Claims are scoped to the **specific technical combination** actually implemented, never to
  the classical primitives (Merkle trees, HMAC, SHA-256, weighted geometric mean, GSN/SACM
  notation). Each draft says so.
- "ARCOS-aligned", "GSN/SACM-aligned", "DARPA-rigor" describe **methodology/notation**, not a
  certification. The drafts preserve those disclaimers.
- Formal-proof claims are stated **under their explicit cryptographic hypotheses** (collision
  resistance, HMAC PRF), tamper-**evident** not tamper-**proof**, single-writer.
- No fabricated test data, commercial-success figures, inventor names, or dates.

---

## File map

```
patent-filing/
  filing-kit/
    00-DIY-FILING-GUIDE.md                 ← you are here
    micro-entity-and-fees.md               ← READ before the 5th filing
    ads-guidance.md
    ids-and-duty-of-candor.md
    declaration-and-assignment.md
    eligibility-and-nonobviousness-strategy.md
  applications/
    _TEMPLATE.md                           ← the packet structure
    01-crta.md … 12-arcos-assurance-case.md
  inventions/                              ← original engineering disclosures (source of truth)
  STATUS.md
```
