---
name: FAM-QD AIGoverner^RTOS Quadradisic Governer
description: Four-pillar RTOS governance chain extending ZeroClaw into scheduler/ISR/memory/temporal domains
---

## Family: FAM-QD — AIGoverner^RTOS Quadradisic Governer

**GP range:** #544–547  
**PCM range:** CCCCXXXI–CCCCXXXIV  
**Next free:** GP-#548, PCM-CCCCXXXV  
**Stage:** all `preparing`  

### Four Pillars

| Pillar | ID | GP | PCM | ZeroClaw bridge |
|---|---|---|---|---|
| Q1 Task Sovereignty | TSOV-CR | GP-#544 | PCM-CCCCXXXI | extends C2P-CR |
| Q2 ISR Integrity | ISRI-CR | GP-#545 | PCM-CCCCXXXII | extends ZCR-SR |
| Q3 Memory Sovereignty | MSOV-CR | GP-#546 | PCM-CCCCXXXIII | extends ZTA-SR |
| Q4 Temporal Proof | TPRF-CR | GP-#547 | PCM-CCCCXXXIV | extends GPC-CR |

### Composite receipt
`QGOV-CR = SHA-384(TSOV + ISRI + MSOV + TPRF + ZeroClaw-GPC-CR)`  
Annual seal: `QGSD-CR`

### Pages
- Hub: `/aigoverner-rtos` → `AiGovernerRtos.tsx`
- Bridge: `/nucleus-aigoverner-rtos` → `NucleusAiGovernerRtos.tsx`
- Live WebCrypto HMAC-SHA-384 testbed on both pages

### Nav wiring
- Added to Header.tsx AI Governer dropdown → "Core Governance" section as first item
- Label: "AIGoverner^RTOS Quadradisic"

### Why "Quadradisic"
Four-rooted (quad + radix): four ZeroClaw bridges, four chain families, four RTOS governance dimensions composing into one QGOV-CR root. "Governer" spelling is intentional brand name (not "Governor").

### PATENT_N exports
PATENT_544–PATENT_547 in `artifacts/atombeam-grid/src/lib/patent.ts`
