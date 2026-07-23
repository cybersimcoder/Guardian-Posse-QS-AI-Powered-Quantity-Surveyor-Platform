---
name: FAM-MB Meeting Browser & Background Governance
description: 10 inventions for virtual backgrounds + cross-browser PQC consistency (Chrome/Firefox/Safari/Edge); GP-#810–#819.
---

# FAM-MB: Meeting Browser & Background Governance

**GP-#810–#819 · PCM-DCXCVII–DCCVI · 10 inventions**
**Next free: GP-#820, PCM-DCCVII**

## Inventions
| Receipt | GP | PCM | Title |
|---|---|---|---|
| MBBG-CR | #810 | DCXCVII | Virtual Background Governance Receipt |
| MBBR-CR | #811 | DCXCVIII | Background Replace/Blur Policy Receipt |
| MBWC-CR | #812 | DCXCIX | WebCrypto Cross-Browser Consistency Receipt |
| MBWF-CR | #813 | DCC | WASM PQC Fallback Receipt |
| MBKS-CR | #814 | DCCI | Cross-Browser Key Serialization Receipt |
| MBPJ-CR | #815 | DCCII | Pre-Join Identity Seal Receipt |
| MBBC-CR | #816 | DCCIII | Background Content Tier Governance Receipt |
| MBCB-CR | #817 | DCCIV | Cross-Browser Session Handshake Receipt |
| MBPA-CR | #818 | DCCV | PQC Parameter Agreement Receipt |
| MBSD-CR | #819 | DCCVI | Meeting Browser & Background Sovereignty Declaration (master) |

## Page
- Route: `/meeting-browser-governance`
- Hub page: `artifacts/atombeam-grid/src/pages/MeetingBrowserHub.tsx`
- Header nav: under Secure Communications sub-group (6th entry)
- Hero badge: 819 inventions total

## Key design notes
- Demo has 4 inputs: capability, meeting ID, browser (CHROME/FIREFOX/SAFARI/EDGE), background type (VIRTUAL_IMAGE/BLUR/AI_GENERATED/NONE)
- MBWC-CR: Firefox auto-shows WASM_POLYFILL mode; Chrome/Safari/Edge = NATIVE_WEBCRYPTO
- MBKS-CR: Safari = JWK format, WEBKIT engine class; Chrome/Edge = SPKI_DER, CHROMIUM; Firefox = GECKO
- MBCB-CR: shows cross-browser handshake — initiator = selected browser, responder = a different browser
- Camera preview mockup: left = standard platform (no receipts), right = FAM-MB sealed (MBBG-CR committed, AI-gen blocked)
- MBSD-CR master seal: all 9 FAM-MB chain roots + session hash

**Why:** User asked for virtual backgrounds (Zoom-style) and critical PQC cross-browser consistency for daily use.
