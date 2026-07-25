---
name: AtomBeam vs Guardian Posse ownership split
description: Which company owns which tech in the atombeam-grid artifact narrative — check before writing any copy that names both.
---

## Ownership map

**Guardian Posse Nucleus owns:**
- PCM-I through PCM-LXVIII codec innovations (all 70 codec inventions in the Nucleus family)
- VeriGate (verification/relay/anchor layer)
- CRTA chain tagging
- Audit trails, compliance tooling, tokenization
- The surrounding team/brand narrative and patent estate

**AtomBeam owns:**
- The NeurPac SDK (a future integration path — not yet delivered as of July 2026)
- The NeurPac compaction codebook/Codebook loader and SDK architecture
- "Data-as-Codewords" and any compaction performance figures quoted from AtomBeam
- The NeurPac commercial codec binary and its marks

## Attribution rule for copy

- **ALL user-facing copy must say "Nucleus codec" not "NeurPac"** — NeurPac is AtomBeam's trademark; GP's brand name for the codec is "Nucleus codec". (Confirmed 2026-07-21.)
- "VeriGate · NeurPac · PCM^RTOS" taglines → **"VeriGate · Nucleus Codec · PCM^RTOS"**
- "NeurPac-compressed" → **"Nucleus codec-compressed"**
- "NeurPac × Nucleus C2 pipeline" → **"Nucleus C2 pipeline"**
- FAM-OP/FAM-NP family labels → **"Nucleus Codec Operational/Deployment Evidence"**
- Breadcrumbs + nav dropdowns referencing the codec → **"Nucleus Codec"**
- Legal disclaimer sections that explicitly cite "NeurPac" as AtomBeam's trademark → **KEEP** (legal attribution, correct as-is)
- Internal code identifiers (file names like `pcmNeurPacOperational.ts`, function names, route paths like `/neurpac-testbed`) → **KEEP** (not user-facing)

**Why:** NeurPac is AtomBeam's registered mark. GP's copy must use its own brand name ("Nucleus codec") for the codec layer to avoid false attribution. Legal disclaimer sections are the only place "NeurPac" should appear in GP artifacts, and those sections explicitly credit AtomBeam.

**How to apply:** any new user-visible string, label, description, or marketing copy that refers to the codec layer must say "Nucleus codec". Check for "NeurPac" before committing new copy to guardian-qs, verified-legal-ai, kojie-tools, kojie-talent-scout, autospec.

**Also applies to agent responses:** when explaining architecture, deployment, or installation to the user — always say "Nucleus" for the GP-side codec process, never "NeurPac". NeurPac is only correct when explicitly discussing AtomBeam's SDK as a third-party integration path. (Confirmed 2026-07-25.)
