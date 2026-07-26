---
name: FAM-GGA Gov^rnd Agent Governance Attestation Chain
description: 8-invention patent family for cryptographic agent-watches-agent chains + new /gov-agent-chain page in guardian-qs
---

## FAM-GGA — Gov^rnd Agent Governance Attestation Chain (GP-#1195–#1202)
The first patent family to specify a cryptographic receipt chain where AI agents audit each other.

8 inventions:
- GGAD (GP-#1195): Agent Decision Chain — seals each decision (input_ctx_hash, model_ver_hash, decision_class, confidence) with HMAC + prevGgadTag before downstream consumption
- GGAV (GP-#1196): Agent Vetting Receipt — watcher agent seals assessment verdict against GGAD tag; UNVETTED-CR if missing
- GGAW (GP-#1197): Agent Watchdog Chain — watchdog seals health receipt (liveness, output distribution, drift score) per epoch; watchdogs watch each other in circular ring; missed epoch = WATCHDOG-FAULT-CR
- GGAM (GP-#1198): Agent Memory Integrity Chain — seals context window (system_prompt_hash, tool_log_hash, retrieved_doc_hash_set) per reasoning step; MEMORY-TAMPER-CR on mismatch
- GGAH (GP-#1199): Agent Handoff Chain — delegating + receiving agents co-seal handoff; HANDOFF-FAULT-CR if missing
- GGAC (GP-#1200): Agent Council Verdict Chain — all GGAD/GGAV receipts → Merkle root → ML-DSA-65 council verdict
- GGAP (GP-#1201): Agent Platform Attestation — GP platform seals all agent chain roots + sw_version_hash + hw_attestation_cert per epoch; platform mismatch invalidates all verdicts in epoch
- GGASD-CR (GP-#1202): Service Declaration — 7 chain roots → Merkle root · dual ML-DSA-65 co-sig

**Why novel:** No existing AI governance framework (NIST AI RMF, EU AI Act, ISO/IEC 42001) specifies a cryptographic receipt chain between agents — they require traceability but define no mechanism. FAM-GGA is first.

Standards: NIST AI RMF GOVERN/MEASURE/MAP pillars · EU AI Act Articles 9, 25, 72 · ISO/IEC 42001 · EO 14110 · NIST SP 600-1 · TCG TPM 2.0 · IEEE 7001-2021 · NSA CNSA 2.0

## Page + routing
- Route: /gov-agent-chain in guardian-qs (auth-gated, Clerk)
- File: artifacts/guardian-qs/src/pages/GovAgentChain.tsx
- Cross-link card added to AIGoverner.tsx (between agent grid and PCM^RTOS patent chain section)
- WatchdogRing SVG diagram: 8 nodes in circular ring, each node is one FAM-GGA invention

## Related
- FAM-GPGV (GP-#870–#879): Gov^rnd Hive Mind — the 12-agent council; FAM-GGA adds the receipting layer on top
- AIGoverner at /ai-governer: Nuclear D&D agents (FAM-QPCM)
- /gp-governer-council: Gov^rnd Live Loop panel

Next free GP#: GP-#1203
