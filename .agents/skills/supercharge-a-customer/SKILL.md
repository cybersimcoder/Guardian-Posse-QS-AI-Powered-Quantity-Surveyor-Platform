---
name: supercharge-a-customer
description: How we treat a customer page/artifact — convert a prospect to a fast YES with a strong, honest posture, and present capability claims as a precise legal/specification document. Use when the user asks to "supercharge" a page, make a section read like a law document / formal spec, strengthen posture for a sales-ready "fast yes", or apply Guardian Posse / Kojie.Works STRICT-HONESTY framing to marketing or capability copy.
---

# Supercharge a Customer

This is the house style for how we treat people we are selling to or proving capability to. Two moves, always together: **earn a fast YES** (strong posture, decisive surfaces) and **stay strictly honest** (no fabricated claims; precise about what is built vs. measured vs. proposed vs. synthetic). The honesty is the posture — it is what makes the YES defensible.

This is the Kojie.Works / Guardian Posse, LLC ethos. Apply it to any artifact in this monorepo (atombeam-grid, kojie-tools, verified-legal-ai, autospec, etc.).

## Non-negotiable: STRICT-HONESTY

Never fabricate regulatory status, certifications, partnerships, customers, or performance numbers. Never imply a claim the code/data does not support. No silent fallbacks. Every strong claim carries an honest scope.

Tag every capability claim with one of four states, and make the tag visible:

- **Built** — exists and runs now; describe it as a fact.
- **Measured** — a number obtained on *this* host / *this* harness; say what was measured and against what. Never present a measured-on-host target as a fielded guarantee.
- **Proposed** — designed but not built; label it "proposal / future work" explicitly.
- **Synthetic** — figures from synthetic data / surrogate stand-ins; say they validate the *pipeline*, not the real system.

When a method has provable mathematical properties, say "proven" only for those properties (e.g. bounded, monotone, severity-gating) — and in the same breath note that empirical/fielded performance is *not* proven if the data is synthetic.

Always include the honest hedge for anything tunable or pre-fielded: **"may or may not require updates / revision as operational data arrives."** Users explicitly want this hedge present, not hidden.

## The "fast YES" posture (sales-ready surfaces)

Make the decision easy and the confidence visible without overclaiming:

- **Lead with a decisive value line**, then a one-line proof strip of 3 honest differentiators (e.g. "Deterministic — no model on the hot path · Tamper-evident receipts · Proven math, honest scope").
- **Primary CTA gets weight** — on atombeam-grid use the volt glow: `shadow-[0_0_30px_rgba(212,255,0,0.2)] hover:shadow-[0_0_45px_rgba(212,255,0,0.35)]`. Keep one clear primary; secondaries stay quiet (outline / text link).
- **Give the skeptic a door**: a quiet "Read the Spec" link to the formal document (below). Confidence = inviting scrutiny.
- Keep copy terse and strong. No hype adjectives that the evidence does not back.

## The legal / specification document treatment

When a page proves capability (the thing that closes the deal), present it as a **formal legal/spec instrument**, not a stack of marketing callouts. This signals precision and accountability.

Structure:

1. **Masthead / letterhead** — bordered block with: entity line (`Guardian Posse, LLC · Verified AI Systems`), a classification line (`Unclassified // Synthetic Evidence` when data is synthetic), serif title, subtitle ("Technical Specification & Disclosure of Capability"), and a metadata row: **Document No. · Revision · Issued · Status**. Status carries the hedge (e.g. "Prototype").
2. **Recitals / preamble** — who the parties are and the purpose of the instrument, in formal prose. State it is "binding only as a statement of current capability, not of fielded performance."
3. **Numbered Articles (§1, §2, …)** — one concern each, monospace `§n` marker, formal serif heading + kicker, body in a left-margin rule (`border-l-2`). Map content to articles: Scope/Architecture, Honest Disclosure (the limitations), Operating Domain (who it's for + Built/Measured/Proposed/Synthetic provisions), Proposed Extensions, Evidence/Testbed (with downloadable artifacts as "Schedule A"), Method (the proven properties), and a Live Demonstration ("Exhibit").
4. **Attestation & revision block** — restate honest scope, the proven properties, the synthetic-data caveat, and the "may or may not require updates" hedge; sign with entity + document id + year.

Each colored disclosure stays, but reframed as an article with a small **seal** (Built/Measured/Proposed/Synthetic/Disclosure) instead of a dashboard box.

## Design conventions (atombeam-grid)

Deepen the existing direction; do not reinvent it.

- Theme: volt accent `#D4FF00` (`--primary: 75 100% 50%`) on green-tinted near-black; sharp edges (`--radius: 0`); fonts Outfit (sans) + Space Mono (mono). A generic `font-serif` is used for formal/legal headings (already used in Hero) — lean on it for masthead and article titles.
- Severity palette already in use: emerald = Built, primary/volt = Measured, sky = Proposed, amber = Synthetic/Disclosure, violet = method/VTS. Keep it consistent.
- Preserve all `data-testid`s and component logic when restructuring a page — this treatment is presentational; never change behavior or weaken a claim to make it look cleaner.

## Build / verify notes

- atombeam-grid, autospec, verified-legal-ai `vite.config.ts` throw at config load unless `PORT` and `BASE_PATH` are set. Build with: `PORT=5000 BASE_PATH=/<slug>/ pnpm --filter @workspace/<artifact> run build`.
- Cross-page links inside an artifact: use `${import.meta.env.BASE_URL}<path>` (BASE_URL has a trailing slash); wouter `<Link>` already prepends the base. Do not change `API_BASE` / prepend BASE_URL to API calls — it breaks production.
- After edits: `tsc` clean, build clean, route 200, and screenshot the page to confirm the document reads as formal and precise.

## Checklist before calling it done

- [ ] Every strong claim is Built / Measured / Proposed / Synthetic and labeled.
- [ ] The "may or may not require updates" hedge is present where anything is tunable or pre-fielded.
- [ ] No fabricated certifications, partners, customers, or numbers.
- [ ] One clear primary CTA with weight; a quiet door to the formal spec.
- [ ] Capability page reads as a precise legal/spec document (masthead, numbered articles, attestation).
- [ ] Logic and `data-testid`s preserved; tsc + build clean; route 200.
