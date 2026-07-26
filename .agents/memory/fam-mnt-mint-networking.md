---
name: FAM-MNT MINT Networking
description: Layer 3 distribution switch governance chain for manufacturing/OT environments; 8 inventions GP-#1219–#1226; teal sidebar section; next free GP-#1227.
---

## FAM-MNT — MINT · Mission Improvements for Networking Technologies

**GP range:** GP-#1219–#1226 · stage: preparing · submitted 2026-07-26  
**Page:** `artifacts/guardian-qs/src/pages/MintNetworking.tsx` → `/mint-networking`  
**Sidebar:** "MINT · Networking" · color: `"teal"` (newly added to GroupColor + GROUP_STYLES)  
**Patent entries:** appended to end of `artifacts/atombeam-grid/src/lib/patent.ts`  
**Next free:** GP-#1227

### 8 Inventions
| Code | GP | Title |
|------|----|-------|
| MNTLS-CR | GP-#1219 | Network Layer Sovereignty Receipt |
| MNTVR-CR | GP-#1220 | VLAN Routing Attestation Receipt |
| MNTOB-CR | GP-#1221 | OT/IT Boundary Governance Receipt |
| MNTSC-CR | GP-#1222 | Segment Change Chain Receipt |
| MNTRL-CR | GP-#1223 | Relay Bridge Network Receipt |
| MNTAR-CR | GP-#1224 | Access Control Receipt |
| MNTFW-CR | GP-#1225 | Firmware Version Chain Receipt |
| MNTSD-CR | GP-#1226 | MINT Network Sovereignty Declaration |

### Key design decisions
- MINT agent runs adjacent to L3 switch (Pi 4 or industrial PC) — no firmware/agent on switch
- Polling via SNMP v3 / SSH / RESTCONF — works with any 802.1Q-compliant switch from any vendor
- GP relay (MNTRL-CR) is the egress path — no VPN, single outbound HTTPS credential
- 60-second receipt window for MNTSC-CR segment changes; CHANGE-UNAUTH-CR on miss
- MNTSD-CR = 7-root Merkle + dual ML-DSA-65 co-sig (network_authority + GP_platform)
- Standards: ISA/IEC 62443 · NIST SP 800-82 Rev.3 · NERC CIP-005/007/010 · CMMC L2

### Sidebar GroupColor extension
Added `"teal"` to `GroupColor` type and `GROUP_STYLES` in Sidebar.tsx.
- dot/label: `bg-teal-400` / `text-teal-400`
- active: `bg-teal-500/15 text-white border border-teal-500/40`
- iconHover/iconActive: `text-teal-400`

**Why:** teal was not in the GroupColor union before — any future sidebar section using `color: "teal"` requires both the type union AND a GROUP_STYLES entry or TypeScript will reject it at build time.
