---
name: FAM-C2 C2 Deployment Governance
description: Four governance layers between NC2-LZ77 and the on-prem stack: link compression, session epochs, evidence vault, sovereignty declaration. GP-#641–#644.
---

# FAM-C2 — Nucleus C2 Deployment Governance

## Patent range
GP-#641–#644 · PCM-DXXVIII–DXXXI · stage: "preparing"
Next free: GP-#645, PCM-DXXXII

## Inventions
| ID | GP | PCM | Title |
|----|----|-----|-------|
| C2LC-CR | GP-#641 | PCM-DXXVIII | C2 Link Compression — per-packet link receipts, anti-replay, gap detection |
| C2SE-CR | GP-#642 | PCM-DXXIX  | C2 Session Epoch — epoch seals for audit-period slicing, air-gap key rotation |
| C2EV-CR | GP-#643 | PCM-DXXX   | C2 Evidence Vault — NC2-compressed POAM/OSCAL/CMMC bundle with Merkle rootHash |
| C2SD-CR | GP-#644 | PCM-DXXXI  | C2 Sovereignty Declaration — annual 5-dimension seal (C2LC+C2SE+C2EV+NLSD+GRSD) |

## Key files
- `artifacts/atombeam-grid/src/lib/nucleusC2Session.ts` — session library (pure TS)
- `artifacts/atombeam-grid/src/pages/NucleusC2Deploy.tsx` — demo page at /nucleus-c2-deploy

## Architecture

### C2LC-CR: Link Compression
- Per-packet: NC2-LZ77 encode (NLEN-CR receipt) → C2 link receipt
- `linkTag = HMAC(seqNum | encodeReceipt.tag | prevLinkTag)`
- Monotonic seqNum + prevLinkTag chain → gap detection, anti-replay, reorder detection without a live clock
- Decode gate: NLDE-CR decompression conditional on linkTag verification

### C2SE-CR: Session Epoch
- `epochTag = HMAC({epochNum, sessionId, encodeCount, firstTag, lastTag, prevEpochTag})`
- `keyRotationCommit = SHA-256(epochTag | epochNum)` — air-gap key rotation derivation anchor
- Epoch seals chain via prevEpochTag — removing/forging one breaks the epoch chain
- Audit surface: 1 seal per epoch vs millions of encode receipts

### C2EV-CR: Evidence Vault
- Per-item SHA-256 hash + Merkle-style rootHash = SHA-256(concat of item hashes)
- `vaultTag = HMAC(rootHash | encodeReceipt.tag)`
- NC2-LZ77 compression of POAM/OSCAL/CMMC JSON bundles → 40–65% reduction
- Receiver verifies vaultTag + rootHash before decompressor runs

### C2SD-CR: Sovereignty Declaration
- Chains: c2lcHead (last linkTag) + c2seHead (last epochTag) + c2evRoot (last vaultTag) + nlsdTag (FAM-NL GP-#640) + grsdTag (FAM-GR GP-#632)
- Records: epochCount, packetCount, vaultCount — quantitative coverage without full chain replay
- `declarationTag = HMAC(all above fields)` — annual archival seal

## Stack integration
FAM-GR (GRSD-CR, GP-#632) + FAM-NL (NLSD-CR, GP-#640) + FAM-C2 (C2SD-CR, GP-#644) =
complete C2 deployment governance: RTOS kernel + codec + link + epoch + vault + annual seal.

## API surface (nucleusC2Session.ts)
```typescript
// C2LC
initC2LinkSession()
c2SendPacket(session, rawPayload, key?) → { session, packet }
c2ReceivePacket(packet, expectedSeqNum, expectedPrevLinkTag, key?) → { decompressed, valid, gapDetected }

// C2SE
initEpochManager(sessionId)
epochTrack(mgr, receiptTag) → mgr
sealEpoch(mgr, key?) → { mgr, seal }

// C2EV
buildEvidenceVault(items, prevTag, key?) → vault
verifyEvidenceVault(vault, key?) → { valid, rootHashMatch, tagMatch }

// C2SD
issueC2SovereigntyDeclaration({ deploymentId, sessionId, periodLabel, epochCount, packetCount, vaultCount, c2lcHead, c2seHead, c2evRoot, nlsdTag?, grsdTag?, key? }) → declaration
```

## Honest scope (per page)
- Demo runs fully in-browser using the same library Node.js would use at field deployment
- Anti-replay: stateless within session; cross-session persistence needs a DB at the receiver
- keyRotationCommit is a derivation anchor only — actual key material never transmitted
- nlsdTag / grsdTag show as "not-yet-issued" in demo; in prod they chain from live FAM-NL/FAM-GR sessions

**Why:**
Three genuine gaps existed after FAM-NL: (1) no governed C2 channel for compressed packets,
(2) no audit-period slicing for long deployments, (3) no bandwidth-efficient governance export.
FAM-C2 closes all three.

**How to apply:**
When wiring real field deployments: nucleusC2Session.ts runs unchanged on Node.js/Deno.
The NeurPac seam (NLAG-CR) and the C2 link seam (C2LC-CR) are independent — swapping the codec
does not affect C2SE/C2EV/C2SD, and upgrading C2 link does not affect the codec.
