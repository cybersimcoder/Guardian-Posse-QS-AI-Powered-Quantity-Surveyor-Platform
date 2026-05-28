# Verified AI Systems — Customers, Value Prop, IP Path Forward
_Owner: Kojie Collins / Guardian Posse, LLC · Kansas City, KS_
_Last updated: 2026-05-28_

---

## 1. The one-sentence value prop

> **We eliminate hallucinations in AI using multi-agent verification,
> math-gated consensus, and a cryptographically-signed audit chain — so
> regulated engineering teams can use AI outputs as defensible artifacts.**

The proof, in technical terms (the *only* thing that survives a federal IPR or NRC audit):

- **4 independent LLMs** vote on every answer (xAI Grok · OpenAI GPT-4o · Google Gemini 2.5 · Anthropic Claude Sonnet)
- **Numerical Consensus**: weighted μ with **CV ≤ 1.0%**
- **Outlier Rejection**: Modified Z-score **|Mᵢ| > 3.5** (Iglewicz & Hoaglin 1993)
- **Citation Agreement**: **Fleiss' κ ≥ 0.75** (Landis & Koch)
- **Vote Quorum ≥ ⌈3n/4⌉**
- **sha256 hash chain** receipt per answer (FIPS 180-4) — tamper-evident, reproducible, defensible
- **No silent fallbacks** — failure modes are explicit

This is the "Truth Algorithm" / sovereign144 / Worthy Lattice™ stack in plain regulatory language.

---

## 2. What we actually ship today

| Product | Audience | What it does | URL |
|---|---|---|---|
| **Guardian QS** | Nuclear D&D PMs, NRC licensees, federal primes | MARSSIM-native project management. 4-agent vision consensus, DCGL tracking, NRC-ready FSS reports, CMII Configuration Vault, EVMS DOE O 413.3B / EIA-748-D | kojie.works/guardian-qs |
| **AutoSpec** | Industrial automation engineers (EPCs, OEMs) | Brand-agnostic calculators with AI engineering peer-review: VFD/drives, IEEE 519 harmonics, NEMA WK², process safety / LOPA / PSV sizing | kojie.works/autospec |
| **Kojie Tools** | All engineers, all disciplines (top of funnel) | 189+ free calculators across 22 disciplines (nuclear, electrical, mechanical, PC, HVAC, ICS cyber), each with AI peer review + audit-chain receipt | kojie.works/kojie-tools |
| **Talent Scout** | Cleared-staffing firms, nuclear primes hiring practitioners | Vertical recruiting: Adzuna + USAJobs + Jooble aggregation, Apollo/Hunter contact enrichment, Gmail outbound, voice-agent screens, follow-up sequencer | kojie.works/talent-scout |
| **Guardian Posse QS** | Subset of Guardian QS for civils / general construction QS | BOQ, variations, rate cards | kojie.works/guardian-qs |

Proof surfaces live on every page (`VerificationBar` strip) and on dedicated pages:
`/math-verification`, `/audit-trail`, `/trust`, `/about`.

---

## 3. ICP — who buys this, ranked

### Tier 1 — bullseye (start here)
1. **DOE-complex project-controls consultancies** (Energration LLC = first dossier).
   Live in Hanford / Oak Ridge / Portsmouth / Paducah / LANL / SRS / NTS orbit.
   They sell EVMS that has to survive Independent Project Review. Our audit chain *is* the IPR-defensible artifact.
2. **NRC Part 50 / Part 30 licensees doing decommissioning** (Westinghouse-managed sites, Holtec D&D sites, university research-reactor decom projects, Pb/Cs/Co-60 source disposers).
3. **Cleared-staffing firms** (NV/TN/WA/SC/NM) needing nuclear-cleared candidates — Talent Scout's wedge.

### Tier 2 — strong fit, longer sales cycle
4. Industrial-automation EPCs (Burns & McDonnell, Black & Veatch, Day & Zimmermann, Jacobs) — AutoSpec audit chain for LOPA / PSV / IEEE 519 deliverables.
5. AEC firms doing federal NQA-1 work — NQA-1 Req.3 text compliance + audit chain.
6. Nuclear utilities running internal corrective-action programs — verified-AI for condition reports.

### Tier 3 — interesting, not first
7. Adjacent regulated verticals: pharma (21 CFR Part 11), aerospace (AS9100), defense (DFARS).

### Not our market
- General SaaS, consumer AI, marketing-AI, "chatbot" plays. We're a compliance posture, not an LLM wrapper.

---

## 4. Named prospects (live dossiers)

| Account | Status | Owner | File |
|---|---|---|---|
| Energration LLC | Dossier complete, no outreach yet | Arnie Whipple (owner) · Basil Human, P.E. · contact@energration.com | `.local/customers/energration.md` |
| _(add as you build them)_ | | | |

---

## 5. IP defensibility — am I unique enough?

**Honest read:** layered defense, not a single moat.

| Layer | Stealable? | Defense |
|---|---|---|
| The math (CV, Iglewicz Z, Fleiss κ, sha256) | **Yes — it's public prior art** (1971/1993/2015). Anyone can implement it. | Keep prompt weights + agent-selection heuristics as **trade secret**. Don't publish those. |
| Brand vocab (*Verified AI Systems*, *Worthy Lattice*, *sovereign144*, *Truth Algorithm*) | Yes if unregistered — anyone can rebrand under our names | **Trademark™ — file with USPTO.** Single biggest cheap lever. |
| The composite system (4 LLMs → weighted μ → Z-reject → κ-gate → quorum → sha256-chained receipt with named regulatory citations) | Conceptually copyable in a few weeks, but specific implementation is non-obvious | **Provisional patent** ($75 USPTO + ~$2-5k attorney) — locks 12-month priority. Crowded space (Patronus, Galileo, Vectara, Arize all filing 2025-26), so move now. |
| Code | Yes (if leaked) | Copyright is automatic on commit. Add LICENSE files. Keep server-side prompt construction in private repo. |
| UI / lockup / palette | Yes | Trade dress builds via consistent use. Design patent on atom-square lockup ~$1k. |
| Regulatory-citation depth + cross-product wiring | **No — this is real engineering, hard to fake** | Just keep shipping. Every commit is dated prior art. |
| `/trust` posture (we apply our own tools to ourselves) | **No — this requires actually doing the work** | Keep the CMII Vault Project #3 self-baseline live. |

**Bottom line:** we're not unique on the math (no one is — Fleiss is from 1971). We're unique on the *composition + regulatory-wiring + brand + receipt chain dated to today*. The brand + first-filer status are the cheap defensible moats. Move on trademarks immediately; provisional patent within 30 days.

---

## 6. Path forward — tasks for Kojie (ranked by ROI, do top-down)

### THIS WEEK — locks the brand (~$1,250, ~2 hrs paperwork)

- [ ] **File 5 trademarks via USPTO TEAS Plus** (ITU = intent-to-use basis):
  - [ ] *Verified AI Systems* (Class 042 — SaaS; Class 009 — software)
  - [ ] *Worthy Lattice* (042, 009)
  - [ ] *sovereign144* (042, 009)
  - [ ] *Truth Algorithm* (042, 009)
  - [ ] *Guardian QS* (042, 009, 035 if business-services)
  - Cost: ~$250/mark × 5 = $1,250. URL: https://teas.uspto.gov/forms/tpw/
  - Pre-flight: TESS search each mark for collisions (https://tmsearch.uspto.gov)
  - You can DIY this; lawyer optional. ITU lets you file before commercial use is proven.

- [ ] **Add © + ™ notices everywhere** the brand appears (footer of all 3 product apps + email templates). 5-min code change — say the word and I'll do it.

### THIS MONTH — locks the method (~$300-$5,300)

- [ ] **File ONE provisional patent** covering the composite verification system:
  - Title draft: *"System and method for cryptographically-receipted multi-agent verification of large language model outputs against regulatory standards"*
  - Claim scope: (1) ingest user query → construct sanitized prompt → dispatch to ≥3 independent LLMs → (2) weighted numerical consensus with CV gate → (3) Modified Z outlier rejection → (4) Fleiss κ citation gate → (5) quorum threshold → (6) sha256-chained receipt with parent-hash linkage → (7) named regulatory citation per gate.
  - DIY path: USPTO EFS-Web, $75-$300 micro/small-entity fee, plain-English spec is OK for provisional.
  - Lawyer path: $2-5k for a polished spec — recommended if you have $$$.
  - 12-month clock starts. Use the year to validate commercial traction before paying $10-20k for the non-provisional.

### NOW — free, do today

- [x] **Publish `prior-art.md` to a public URL** — DONE 2026-05-28. Live at `https://kojie.works/kojie-tools/legal/prior-art` (route registered in `kojie-tools/src/App.tsx`, linked from `/trust` and `/audit-trail` footers). Renders the full 10-step composite pipeline, prior-art-not-claimed table, brand-marks table, and 35 U.S.C. § 102(a)(1) effect statement with structured TechArticle JSON-LD for SEO/legal indexing.

- [ ] **Hire trademark/IP attorney for a 30-min consult** ($0-$300 — many do free intros). Validate the 5 marks + provisional approach. Recommend: search "trademark attorney Kansas City" or use LegalZoom IP referral.

- [ ] **Document conception dates internally**. The `prior-art.md` + git log + Replit checkpoint commit `3adf513b` (2026-05-28) are your dated conception evidence. Keep them.

### NEXT 90 DAYS — proves commercial use (required for trademark to become enforceable)

- [ ] **First paid pilot** — Energration LLC is the warmest. See `.local/customers/energration.md` for the 5 named pitch angles. Arnie Whipple is the lead.
- [ ] **Second paid pilot** — pick from Tier 1 list above. Cleared-staffing wedge (Talent Scout) is the fastest revenue path because it's transactional, not enterprise.
- [ ] **Specimen of use** for each trademark — screenshot of the mark in commercial use (product UI, invoice, email signature, contract). Required to convert ITU trademarks to registered ®.
- [ ] **Build the customer pipeline** — add 5-10 more dossiers under `.local/customers/` using the energration.md template.

### 6-12 MONTHS — converts ITU to ® and provisional to full patent

- [ ] Trademark Statement of Use filings (~$100/mark) once commercial use is documented.
- [ ] Non-provisional patent conversion (~$10-20k with attorney) — only if commercial traction justifies.
- [ ] Defensive publication strategy: blog series on `/blog` covering each math gate, citing every regulation. SEO + prior-art lock combined.

---

## 7. Open questions for Kojie (decide before THIS WEEK tasks)

1. **Owning entity**: file marks under *Guardian Posse, LLC* or a new IP-holding LLC? (Holding LLC is cleaner for licensing later but adds $50/yr KS franchise tax.)
2. **Foreign filing**: Madrid Protocol for international marks ($~750 add-on) — only if EU/UK/JP customers are realistic in 12 mo. Skip for now if US-only.
3. **Attorney**: DIY all 5 marks, or hire? My read: DIY the 5 trademarks (TEAS Plus is genuinely usable), hire for the provisional patent.

---

## 8. Files cross-referenced

- `prior-art.md` — dated public method disclosure (this repo)
- `replit.md` — full product overview
- `.local/customers/energration.md` — first prospect dossier
- `.local/contacts-to-find.md` — Hunter checklist for outbound (10 contacts pending)
