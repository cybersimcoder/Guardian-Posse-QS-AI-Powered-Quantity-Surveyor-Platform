---
name: FAM-ML Live Meeting Governance
description: 10 daily-use live meeting governance inventions — link share through sovereignty declaration; GP-#800 milestone.
---

# FAM-ML: Live Meeting Governance

**GP-#800–#809 · PCM-DCLXXXVII–DCXCVI · 10 inventions**
**Milestone: GP-#800 is the 800th Guardian Posse invention.**
**Next free: GP-#810, PCM-DCXCVII**

## Inventions (receipt IDs)
| Receipt | GP | PCM | Title |
|---|---|---|---|
| MLLS-CR | #800 | DCLXXXVII | Meeting Link Share Receipt |
| MLJN-CR | #801 | DCLXXXVIII | Participant Join Receipt |
| MLAT-CR | #802 | DCLXXXIX | Waiting Room Admit/Deny Receipt |
| MLSC-CR | #803 | DCXC | Screen Share Authorization Receipt |
| MLRN-CR | #804 | DCXCI | Identity / Display-Name Binding Receipt |
| MLRC-CR | #805 | DCXCII | Recording Consent Receipt |
| MLBR-CR | #806 | DCXCIII | Breakout Room Sovereignty Receipt |
| MLCO-CR | #807 | DCXCIV | Co-Host Delegation Receipt |
| MLCL-CR | #808 | DCXCV | Meeting Closure Receipt |
| MLSD-CR | #809 | DCXCVI | Live Meeting Sovereignty Declaration (master seal) |

## Page
- Route: `/live-meeting-governance`
- Hub page: `artifacts/atombeam-grid/src/pages/LiveMeetingHub.tsx`
- Header nav: under Secure Communications sub-group (5th entry)
- Hero badge: 809 inventions total

## Key design notes
- All 10 stage:"preparing" in patent.ts
- MLSD-CR binds all 9 FAM-ML chain roots under one session hash (same master-seal pattern as VC2D-CR, SCSD-CR, etc.)
- Live WebCrypto demo: select any of 10 capabilities, set meeting ID, get full receipt fields
- Daily-use comparison strip: standard platform × vs FAM-ML ✓ (link forwarding, participant list, waiting room, recording consent, breakout rooms)
- Meeting lifecycle flow: 10-step vertical chain from link share → sovereignty declaration

**Why:** User asked for "daily-use secure meeting features" extending video call work — link sharing, participant admits, breakout rooms, co-host delegation, recording consent.
