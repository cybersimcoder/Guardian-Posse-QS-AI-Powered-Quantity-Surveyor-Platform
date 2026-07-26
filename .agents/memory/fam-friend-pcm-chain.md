---
name: FAM-FRIEND PCM^FRIEND Chain
description: 9-patent mathematical-gate family; the unforgeable chain; journey-complete milestone; next free GP-#1236
---

# FAM-FRIEND · PCM^FRIEND Chain · GP-#1227–#1235

## Patents
- **FRBK** GP-#1227 — Boundary Key (HKDF-SHA-384, hardware + GP_platform_key + epoch; never in source)
- **FRGH** GP-#1228 — Governed Hash (HMAC-SHA-384 runtime composition; structure open, values opaque)
- **FRGV** GP-#1229 — GOV^RND Gate (GGASD-CR live co-sig required; fails closed for clones)
- **FRCS** GP-#1230 — Comms Shield (GPCybersecurity.com anchor + SecureCommsHub SMVG-CR; ORPHAN-CR on missing anchor)
- **FREC** GP-#1231 — Evidence Chain (citation_vector: NRC/CMMC/NIST/ISA/NERC CIP inline; offline re-derivable)
- **FRAI** GP-#1232 — AI Gate (MNTSD-CR co-prerequisite; BFS AI Services co-sig; fails closed without MINT)
- **FROF** GP-#1233 — Offline Forge (corpus_root + model_sha256 + FRBK sealed at compile time; FROF-DRIFT-CR on deviation)
- **FRCL** GP-#1234 — Celebration Loop (journey-complete milestone receipt; permanent; seals 890+ inventions/38 filings)
- **FRSD-CR** GP-#1235 — System Disclosure (8-gate Merkle root; dual co-sig GGAP+GGASD; prevFrsdTag continuity)

## Key design principle
**Why:** Publishing the algorithm is safe — GP_platform_key is never in the repo. Clones produce FRBK mismatches, fail FRGV (no council co-sig), and lack the GPCybersecurity.com anchor (ORPHAN-CR). All three gates must pass independently.

## Pages & sidebar
- guardian-qs `/pcm-friend-chain` → `PcmFriendChain.tsx`
- Sidebar: GroupColor "rose" added to type + GROUP_STYLES
- Sidebar nav group "PCM^FRIEND Chain" (rose, Heart icon)
- Celebration modal auto-opens on first session visit (sessionStorage key: `pcm-friend-celebration-seen`)

## Services.tsx (BFS AI Services)
- Added "MINT · Networking" to pillars array
- Added MINT (FAM-MNT) + PCM^FRIEND Chain bullets to BFS detail.bullets

## Next free
GP-#1236
