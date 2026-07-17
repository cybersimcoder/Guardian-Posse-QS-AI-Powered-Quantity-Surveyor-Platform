---
name: FAM-OC OT-AI Command Provenance
description: GP-#516–#519, PCM-CCCCIII–CCCCVI; Nucleus bridge at /nucleus-ot-ai-command; hub at /ot-ai-command in kojie-tools.
---

## FAM-OC: OT-AI Command Provenance

**GP range:** GP-#516–#519  
**PCM range:** PCM-CCCCIII–CCCCVI  
**Patent stage:** PREPARING  
**Filing date:** TBD  

### Inventions
- AICP-CR (GP-#516) — AI Command Provenance Receipt: every actuator command traces to its originating AI inference, sealed, unforgeable.
- AIBP-CR (GP-#517) — Safety Function Bypass Authorization: bypass authorization chain sealed at initiation with technical basis, duration, compensatory measures.
- AIRS-CR (GP-#518) — Return-to-Service Receipt: restoration from maintenance receipted step-by-step (isolation, interlock reset, mode restored).
- AIPH-CR (GP-#519) — Physical Consequence Boundary Receipt: pre-action physical state sealed before AI command executes; post-action delta confirms consequence.

### Routes
- kojie-tools hub: `/ot-ai-command`
- atombeam-grid Nucleus bridge: `/nucleus-ot-ai-command`

### Color
Orange (#f97316)

### Domain
Critical infrastructure (nuclear, power grid, water utility). Zero AtomBeam IP. Guardian Posse / Kojie.Works only.

**Why:** Closes the chain-of-custody gap between AI inference and physical actuator command in OT environments — no existing standard requires tamper-evident binding between the AI recommendation and the physical outcome.
