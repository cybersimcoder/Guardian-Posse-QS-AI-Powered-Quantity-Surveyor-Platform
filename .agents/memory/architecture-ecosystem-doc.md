---
name: Architecture & ecosystem doc (ARCHITECTURE.md)
description: The canonical team-facing platform architecture + ecosystem + patent document and the honesty constraints that keep it from drifting.
---

# ARCHITECTURE.md — canonical ecosystem document

Root `ARCHITECTURE.md` (Doc GP-ARCH-001) is the canonical team-facing overview of the
Guardian Posse / Kojie.Works platform: Truth-Verified methodology, STRICT-HONESTY
branding doctrine, platform architecture, every product, tech stack, and the full
Guardian Posse patent portfolio.

**Why:** built as our answer to a third-party (Eudorus) architecture overview — same
rigor, our ecosystem. It restates capability as Built/Measured/Proposed/Synthetic.

**How to apply / drift rules (this doc is a derived view — keep it in lockstep):**
- **Patent stages** mirror `patent-filing/STATUS.md` + `artifacts/*/src/lib/patent.ts`.
  #01–#10 = submitted provisional 2026-06-22 (label "filed", NOT "Patent Pending");
  #11–#12 = preparing (no provisional, stand on own filing date); #13 = preparing
  non-provisional. Flip to "pending" only when a USPTO receipt arrives. Re-run a
  factual pass on stage wording whenever STATUS.md changes.
- **§119(e) 12-month window applies only to #01–#10** (the ones with a filed
  provisional). Do NOT write "re-file ALL inventions within 12 months."
- **AtomBeam boundary:** AtomBeam's issued compaction estate is THEIRS — never list it
  as Guardian Posse IP. Only the 13 inventions are ours; CRTA/VeriGate (#01/#02) ARE ours.
- **Verification honesty:** audit chain tamper-evident (not -proof), single-writer;
  keyed-HMAC dormant-until-keyed + non-FIPS; skip≠pass; freshness = staleness bound.
- **Proofs:** Isabelle/HOL core theorems proved; `sorry` Leap A/B items NOT proved;
  Isabelle not in deploy image; proofs:check is source-audit-only.
- **Consensus:** the multi-agent consensus METHOD is built; invention #13 (the gate as a
  claimed construction) is still "preparing" — never swap them. The Guardian-Posse
  relay/"multi-agent" narrative does NOT re-derive; only VeriGate edge + legal gate do.
