---
name: FAM-OP On-Prem AI Inference Governance
description: AI Governer inference runs on-prem without cloud connectivity. Model weights receipted before every call. Fallbacks, state transitions, model updates all governance events. 8 inventions.
---

# FAM-OP — On-Prem AI Inference Governance

**GP-#681–#688 · PCM-DLXVIII–DLXXV**
**Next free: GP-#689, PCM-DLXXVI**

## Page
- Route: `/on-prem-ai-inference`
- Component: `artifacts/atombeam-grid/src/pages/OnPremAiInference.tsx`
- Lib: `artifacts/atombeam-grid/src/lib/nucleusOnPremInference.ts`
- Nav: AI Governer → ① Platform — Start Here (item 12, after C2 Link Intelligence)

## Inventions

| Abbrev | PCM | GP | Description |
|--------|-----|-----|-------------|
| OPIG | PCM-DLXVIII | GP-#681 | On-Prem Inference Gate — AI output cannot be acted on without valid opigTag (input+output+model bound) |
| MSRG | PCM-DLXIX  | GP-#682 | Model State Receipt Gate — weights hashed + receipted before inference; mismatch = blocked |
| CGDS | PCM-DLXX   | GP-#683 | Connected/Gap/Disconnected State Machine — state transitions are CRTA receipts; chain never breaks |
| FBIA | PCM-DLXXI  | GP-#684 | Fallback Inference Architecture — fallback activation is receipted with reason + fallback output |
| AIDB | PCM-DLXXII | GP-#685 | AI Decision Boundary — RTOS task executes only after aidbTag verified; below threshold = human required |
| MUVG | PCM-DLXXIII| GP-#686 | Model Update Validation Gate — weight delta/version bump requires receipted authorization |
| LAIR | PCM-DLXXIV | GP-#687 | Local AI Inference Receipt Chain — period-head commits to full sequence; one hash proves operating period |
| OPSD | PCM-DLXXV  | GP-#688 | On-Prem AI Inference Sovereignty Declaration — all 7 heads into one period artifact |

## Key lib exports (nucleusOnPremInference.ts)
- `REGISTERED_MODELS: ModelDescriptor[]` — 3 demo models (agcp-classifier-v3, ppac-predictor-v2, cama-detector-v1)
- `STATES: Record<ConnectivityState, StateInfo>` — CONNECTED/GAP/DISCONNECTED state definitions
- `computeModelHash(model)` → SHA-256 string (deterministic from modelId+version+arch+paramCount+quant)
- `msrgModelCheck(model, prevTag)` → MsrgReceipt
- `opigInference(inputText, model, seqNo, prevTag, msrg)` → OpigReceipt
- `cgdsTransition(from, to, reason, gapMs, prevTag)` → CgdsReceipt
- `fbiaFallback(reason, inputText, prevTag)` → FbiaReceipt
- `aidbBoundary(opig, confidenceThreshold, taskId, prevTag)` → AidbReceipt (AUTONOMOUS vs HUMAN_REQUIRED)
- `muvgValidate(prevModel, newModel, updateSource, prevTag)` → MuvgReceipt
- `opsdDeclaration(periodId, receiptCount, heads)` → OpsdReceipt
- `runOnPremEpoch(inputText, state, modelIdx, periodId)` → OnPremEpochResult

## CGDS state behavior
| State | Inference Route | Chain Continues? |
|-------|----------------|-----------------|
| CONNECTED | OPIG → live model | Yes |
| GAP | OPIG → cached model + MSRG age check | Yes |
| DISCONNECTED | FBIA → static lookup table | Yes (fallback receipted) |

## Cloud AI vs On-Prem (why competitors can't replicate)
- OPIG: cloud API has no local model — no receipt before action
- MSRG: cloud model weights are opaque — hash impossible
- CGDS: cloud offline = 500 error — no chain continuity
- FBIA: cloud fallback is unreceipted degradation
- AIDB: no RTOS task boundary — AI output IS the response
- MUVG: cloud model updates are provider-managed — invisible to the client

**Why:** The key insight driving FAM-OP: FAM-LT covers training governance, but nobody had invented INFERENCE governance for on-prem AI. The gap between "we trained it here" and "we proved what it decided at runtime" is the moat. AIDB + OPIG together close this — AI cannot act, only recommend; action requires RTOS task + receipt verification.
