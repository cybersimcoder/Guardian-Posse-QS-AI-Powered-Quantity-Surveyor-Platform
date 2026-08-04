---
name: SovereignPi Hardware Series
description: 7 purpose-built Pi nodes bridging existing GP patent families into physical hardware; brand name, patent numbers, and node-to-family mapping.
---

# SovereignPi Hardware Series

**Brand name:** SovereignPi (no trademark — user confirmed not trademarked yet; do not add ™)
**Sub-brand eyebrow:** "GP Hardware Intelligence Series"
**Page route:** `/forward-plan-engine/upgrades`
**Sidebar nav label:** "SovereignPi"

## Node inventory

| Node | Patent | CR tag | Source family |
|------|--------|--------|---------------|
| FPE-HARVEST-Pi | GP-#1847 | FPEH-CR | New — FPE field intelligence |
| GP-HUB-Pi Pro | GP-#1848 | GHUB-CR | New — fleet command hub |
| MINT-Pi Industrial | GP-#1849 | MNTX-CR | FAM-MNT (GP-#1219–1226) |
| PenTest-Pi Elite | GP-#1850 | PTEX-CR | FAM-PTP (GP-#1766–1775) |
| PCM-SIGNAL-Pi | GP-#1851 | PCMS-CR | FAM-PCM4 / Nucleus codec (not NeurPac — NeurPac=AtomBeam only) |
| PostQuantum-Pi | GP-#1852 | PQPI-CR | FAM-PQE (GP-#1756–1765) |
| CMMC-Pi | GP-#1853 | CCPI-CR | FAM-SCA / SpiderClaw CMMC |

**Next free GP number:** GP-#1854

**Why:** User approved the SovereignPi brand as the product line name for all GP Pi hardware nodes. Each node bridges an existing GP patent family into physical GPIO hardware. Patent numbers were minted sequentially starting from GP-#1847 (first free after FAM-RMF consumed GP-#1837–1846).

**How to apply:** When adding a new SovereignPi node, assign the next free GP number, create a CR tag (short 4-letter prefix + "PI-CR"), document which FAM family it extends, and add it to the page at `artifacts/forward-plan-engine/src/pages/upgrades.tsx`. Always check the table above and the FAM-* topic files before minting a number to avoid collision.
