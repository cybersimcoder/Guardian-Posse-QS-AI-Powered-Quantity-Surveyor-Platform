# Micro entity, small entity, and fees — read before filing the 5th application

> Fees and income thresholds change (the USPTO adjusts them periodically — there was a
> major fee change effective 2025). **Do not trust any dollar figure written here as
> current.** Always pull the live numbers from the official **USPTO Fee Schedule**
> (https://www.uspto.gov/learning-and-resources/fees-and-payment/uspto-fee-schedule)
> at the moment you file. The *rules* below are stable; the *numbers* are not.

---

## The entity-status discount tiers (37 CFR 1.27, 1.29)

| Tier | Discount off the undiscounted fee | Form |
|---|---|---|
| Large entity | none | — |
| **Small entity** | ~60% off | PTO/SB/15 (or check the ADS / fee-transmittal box) |
| **Micro entity** | ~80% off | **PTO/SB/15A** (gross-income basis) |

Micro entity is the cheapest. The three USPTO fees that matter at filing for a utility
non-provisional are the **basic filing fee**, **search fee**, and **examination fee**
(37 CFR 1.16(a)/(k)/(o)). Excess-claims fees apply only if you file **more than 20 total
claims or more than 3 independent claims** (37 CFR 1.16(h)/(i)) — the drafts in this kit
stay at/under those limits to avoid extra fees; keep them there unless you have a reason.

---

## Micro-entity eligibility (gross-income basis) — 37 CFR 1.29(a)

You must meet **all four**:

1. You qualify as a **small entity** (37 CFR 1.27).
2. You have **not been named as an inventor on more than four previously filed U.S.
   nonprovisional applications.** **Excluded from the count:** provisional applications,
   PCT applications for which the U.S. basic national fee was not paid, and applications
   you assigned/are obligated to assign to a previous employer.
3. Your **gross income** in the previous calendar year did not exceed the **"Maximum
   Qualifying Gross Income"** (the USPTO sets this at **3× the median household income**
   reported by the Census Bureau — look up the current figure on USPTO.gov; do not guess).
4. You have not assigned/licensed (and are not obligated to assign/license) the application
   to an entity whose gross income exceeded that limit.

### ⚠️ The consequence for filing 12 of these

- Your **10 provisionals do NOT count** toward the four-application limit (they are excluded).
- The application you are **currently filing** does not itself count toward the limit.
- So, counting only **nonprovisionals**: you remain under "more than four previously filed"
  through your **fifth** nonprovisional (when you file #5, you have 4 previously filed — that
  is *not* "more than four", so #5 still qualifies). On the **sixth** nonprovisional you have
  5 previously filed → "more than four" → **micro entity is lost; you drop to small entity**
  (≈2× the micro-entity fees) for #6 through #12.
- **Count YOUR actual prior nonprovisionals first.** If you have already filed any
  nonprovisional applications before this batch, subtract them. The "first five" figure
  assumes you start this batch with zero prior nonprovisionals.

**Practical implication:** if cost matters, file the **strongest five first** at micro-entity
rates (the engineering read in `inventions/` rates #01 CRTA, #05 OPM, #06 Duality as
strongest; #11 and #12 are the only ones with no provisional and the nearest independent
bar dates). The remaining seven will be billed at small-entity rates regardless of order,
so order them by importance, not by fee.

> A false micro-entity certification has serious consequences (it can render a patent
> unenforceable). If you are unsure whether you still qualify, **certify small entity** —
> it is safe and still ~60% off.

---

## DOCX vs PDF — the non-DOCX surcharge (37 CFR 1.16(u))

The USPTO charges a **non-DOCX filing surcharge** on utility non-provisionals filed under
§111(a) if the specification/claims/abstract are **not** submitted in DOCX. The micro-entity
surcharge is reduced but nonzero. **To avoid it entirely: paste each packet's PART A
(specification, claims, abstract) into a `.docx` and upload that DOCX in Patent Center.**
Drawings still go up as PDF; that's fine — the surcharge is specifically about the
specification document format.

---

## Rough budgeting method (do the arithmetic with live numbers)

For each application: `basic filing + search + examination` at your entity tier, plus
(only if over the limits) excess-claim fees, plus (only if not DOCX) the surcharge.

Multiply by 12, but split the entity tier: **micro** for your first five eligible
nonprovisionals, **small** for the rest. Pull every number from the live fee schedule the
day you file and confirm in the Patent Center fee calculator before paying.
