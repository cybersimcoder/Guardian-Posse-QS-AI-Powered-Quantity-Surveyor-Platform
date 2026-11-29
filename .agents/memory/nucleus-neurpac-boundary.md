---
name: Nucleus vs NeurPac IP boundary
description: Critical brand/IP accuracy rules — Nucleus (GP's) vs NeurPac (AtomBeam's); patents, terminology, bit ranges.
---

## The Rule

## Current product-retirement direction

Remove the legacy third-party testbed and its obsolete documentation from
current source and release delivery; do not merely rename its claims to Nucleus.
The operator also requires DARPA proposal material excluded from releases and
its obsolete documents deleted because of potential FCI. Potential FCI is an
operator concern, not an independently established classification.

**Why:** On 2026-11-28 the operator explicitly requested deletion rather than
another keep-but-ignore cleanup for these materials.

**How to apply:** Check actual staged releases and nested exports, not just
navigation. Keep proposal contents out of chat and external processing.
Preserve Nucleus functionality and truthful ownership. Do not rewrite signed
evidence or immutable patent originals; identify any conflict separately.
Current-source deletion does not establish erasure from old releases or history.

Retirement must preserve the functioning Nucleus compression → PCM governance
connection, not merely leave two separately passing libraries.

**Why:** On 2026-11-28 the operator reiterated that Nucleus must keep working
with PCM after the removal and authorized the necessary reliability work.

**How to apply:** Exercise the connected data path and its failure handling.
Keep workspace fixtures, physical-device acceptance and production readiness
distinct; do not restore retired third-party material as a repair shortcut.
Keep full checkout identity separate from delivery membership: reverify the
entire original checkout, but compare staged build custody only with the
filtered delivery inventory, including resumed builds.

**Why:** Exclusions must neither weaken original-source integrity nor make an
otherwise clean isolated build fail because intentionally omitted files are absent.

## Ownership boundary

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
