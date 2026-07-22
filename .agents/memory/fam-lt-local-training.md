---
name: FAM-LT Local Training Governance
description: CRTA-receipted local model training for air-gapped deployments — closes the training → inference → agentic action loop.
---

# FAM-LT: Local Training Governance

**GP range:** GP-#633–#636  
**PCM range:** PCM-DXX–DXXIII  
**Page:** `/local-training-governance` (LocalTrainingGovernance.tsx)  
**Patent exports:** PATENT_633–PATENT_636 (all stage: "preparing")  
**Next free:** GP-#637, PCM-DXXIV

## Inventions

| ID | GP | PCM | Name |
|---|---|---|---|
| LTRG-CR | GP-#633 | PCM-DXX | Local Training Receipt Gate |
| LTDP-CR | GP-#634 | PCM-DXXI | Local Training Data Provenance |
| LTCP-CR | GP-#635 | PCM-DXXII | Local Training Checkpoint Proof |
| LTAG-CR | GP-#636 | PCM-DXXIII | Local Training Agentic Gate |

## What It Does

- **LTRG-CR:** CRTA chain over every gradient step — {epoch, step, batchHash, loss, gradNorm, modelHashDelta, prevTag}
- **LTDP-CR:** Merkle-chained dataset shard hashes with CUI boundary assertion — data never leaves air-gap
- **LTCP-CR:** Model weight hash anchored at each checkpoint save — full training provenance travels with deployed model
- **LTAG-CR:** Every agentic action from locally-trained model carries training run + checkpoint + data root provenance

## Key Design Decisions

- Runs entirely on WebCrypto / node:crypto — no cloud call, full air-gap compatibility
- SpiderClaw integration: LTAG-CR makes agentic POAM updates cite their training run
- Confidence gate: below-threshold actions produce LTAG-ALERT receipt before execution
- GP-RTOS integration: GRTN-CR task switch receipts interleave with LTRG-CR epoch receipts in the same monotonic chain

**Why:** User asked "We NEED local model training once deployed offline. In governance." The loop was: data → train → checkpoint → inference → action. FAM-LT receipts every node of that loop.

**How to apply:** When building offline/on-prem AI features that take agentic actions, ensure LTAG-CR wraps every action. Do not claim "training" for inference-only local model use — training requires actual gradient steps with LTRG-CR receipts.
