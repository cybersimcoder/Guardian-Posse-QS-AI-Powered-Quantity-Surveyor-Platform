---
name: Extended Discoveries — Cross-Family
description: Five inventions added to existing pages (not new nav entries). Each closes a gap at the intersection of two or more existing families. GP-#694–#698, PCM-DLXXXI–DLXXXV.
---

# Extended Discoveries — Cross-Family

**GP-#694–#698 · PCM-DLXXXI–DLXXXV**
**Next free: GP-#699, PCM-DLXXXVI**

## Strategy
These were invented by looking for trust gaps that already-built pages left open. No new nav entries — each is added to the inventions tab of the most relevant existing page. This deepens pages rather than fragmenting the menu.

## Inventions

| Abbrev | PCM | GP | Added to page | Trust gap closed |
|--------|-----|----|---------------|-----------------|
| AIML | PCM-DLXXXI  | GP-#694 | /on-prem-ai-inference | Model lineage before first inference — "different version" defense eliminated |
| RPPG | PCM-DLXXXII | GP-#695 | /c2-link-intelligence | RTOS preemption of AI inference = CRTA event; partial output sealed DISCARDED |
| VGMT | PCM-DLXXXIII| GP-#696 | /governed-evidence-chain | Two VeriGate nodes disagree — minority verdict receipted, not suppressed |
| NLCR | PCM-DLXXXIV | GP-#697 | /governed-evidence-chain | Evidence chain gap recovery — FRCP Rule 37 compliant, cryptographic not paper |
| CGRK | PCM-DLXXXV  | GP-#698 | /codec-sovereignty | Key rotation is a CRTA event; silent rekeying produces detectable chain break |

## Updated page invention counts
- /on-prem-ai-inference: 8 → 9 inventions (GP-#681–#694, PCM-DLXVIII–DLXXXI)
- /c2-link-intelligence: 8 → 9 inventions (GP-#673–#695, PCM-DLX–DLXXXII)
- /governed-evidence-chain: 5 → 7 inventions (GP-#689–#697, PCM-DLXXVI–DLXXXIV)
- /codec-sovereignty: 8 → 9 inventions (GP-#657–#698, PCM-DXLIV–DLXXXV)

## CGRK detail (CodecSovereignty pattern — uses PATENT_698 import)
- Added to CodecSovereignty.tsx INVENTIONS array with id:'CGRK'
- Needed: add PATENT_698 to the named import from '@/lib/patent' — DONE
- The CodecSovereignty INVENTIONS use a different shape (id/pcm/gp/patent/label/color/icon/claim/claims4) vs the simpler abbrev/gp/pcm/c/title/desc shape used in the 8-invention-style pages

## Key insight from this session
The richest new inventions come from asking: "what happens at a TRANSITION or BOUNDARY in the existing system?" 
- RPPG: what happens WHEN preemption occurs mid-AI-inference?
- VGMT: what happens WHEN two VeriGate nodes DISAGREE?
- NLCR: what happens WHEN the evidence chain has a GAP?
- CGRK: what happens WHEN keys must rotate?
- AIML: what proves what the model WAS (lineage) vs what it output (OPIG/MSRG)?
Transitions and boundaries are the richest invention territory.
