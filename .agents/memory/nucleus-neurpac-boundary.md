---
name: Nucleus vs NeurPac IP boundary
description: Critical brand/IP accuracy rules — Nucleus (GP's) vs NeurPac (AtomBeam's); patents, terminology, bit ranges.
---

## The Rule

**Nucleus ≠ NeurPac.**

- **Nucleus** is GP's own compression engine built on the Raspberry Pi mesh.
- **NeurPac** is AtomBeam's codec — set up as a testbed in the GP codebase that was never put into production; AtomBeam has never delivered their IP to GP.
- The issued USPTO patents (US 11,424,760 B2, US 11,687,241 B2, US 11,422,978 B2, US 20250291485 A1) belong to **AtomBeam**, not to GP.
- **GP has no issued patents.** GP has 113+ provisional applications filed (stage: submitted).

## Terminology

| Wrong (AtomBeam / NeurPac) | Correct (Nucleus / GP) |
|---|---|
| "compaction" / "compacted" | "compression" / "compressed" |
| 3–10 bit codewords | 4–12 bit codewords |
| "Patent-Protected" Mismatch Handler | Mismatch Handler (no patent claim) |
| "We have four issued US patents" | "We have 113+ provisional applications filed" |

## Where this appeared (study guide)

All of the following were removed/corrected in the GP Mastery study guide:
- "The Patent Portfolio Behind Nucleus" section (entire 4-patent card block)
- "US Patent 11,687,241 B2 covers the mismatch-probability fallback" inline claim
- "each a separate patented invention" in PCM pipeline description
- "compact codeword of 3 to 10 bits" → "compressed codeword of 4 to 12 bits"
- Bit range grid: 3–5 / 5–8 / 7–10 → 4–6 / 6–9 / 8–12
- Phase 1 "Get the USPTO patents" → removed
- Module 14 "Issued USPTO Patents" box → removed; replaced with FAM coverage map

**Why:** GP's study guide incorrectly attributed AtomBeam's issued patents to Nucleus/GP, and used AtomBeam's terminology ("compaction", "3-10 bit"). This is a material IP accuracy error with legal implications — never re-introduce these claims.

**How to apply:** Any time content describes Nucleus codec mechanics, verify: (1) no patent numbers cited, (2) "compression" not "compaction", (3) 4–12 bit not 3–10 bit, (4) GP's IP claim = provisionals only, not issued grants.
