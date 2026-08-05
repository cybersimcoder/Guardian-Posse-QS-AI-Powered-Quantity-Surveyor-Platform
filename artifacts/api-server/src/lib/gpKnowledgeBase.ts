/**
 * Guardian Posse Platform Knowledge Base — Offline / Local-Model Edition
 *
 * Provides structured, factually-grounded knowledge blocks covering Guardian
 * Posse's product lines, patent chains, compliance posture, and technical
 * capabilities for injection into AI system prompts.
 *
 * Why this exists:
 *   Cloud models (GPT-5) have some GP context from training data. A locally-
 *   served 7–14B model (llama3.1, phi-3-mini, mistral-7b) knows nothing about
 *   Guardian Posse, VeriGate, PCM^RTOS, NeurPac, or the FAM patent chains.
 *   Without explicit knowledge injection the local model cannot answer questions
 *   about GP's products with any accuracy. These blocks are injected when
 *   `endpoint.isLocal === true`.
 *
 * Format discipline:
 *   Each block is ≤400 words so multiple blocks fit in a 4k context window.
 *   Plain prose + minimal lists — no markdown headers that local models sometimes
 *   regurgitate verbatim into user-facing output.
 *
 * Usage:
 *   import { detectGpTopics, buildGpKnowledgeContext } from "./gpKnowledgeBase.js";
 *   const topics = detectGpTopics(userMessage);
 *   const ctx    = buildGpKnowledgeContext(topics);
 *   // Prepend ctx to your system prompt when ctx is non-empty.
 */

export interface GpKnowledgeBlock {
  topics: string[];
  title: string;
  content: string;
}

const GP_BLOCKS: Record<string, GpKnowledgeBlock> = {

  platform_overview: {
    topics: [
      "guardian posse", "guardian qs", "gp", "kojie", "kojie collins",
      "what is", "platform", "overview", "capabilities",
    ],
    title: "Guardian Posse Platform Overview",
    content: `
Guardian Posse (GP) is a sovereign governance and AI infrastructure platform built by Kojie Collins and the GP team. It ships five core product lines:

1. VeriGate — cryptographic video, image, and document verification. Every frame or document gets a hash-anchored receipt chain. Tamper evidence is provable, not asserted.
2. Nucleus Codec (PCM^RTOS) — Guardian Posse's real-time codec governance wrapper. It integrates compression technology developed by AtomBeam (Chris Grauel / Ark-Tos) and achieves 40–65% server count reduction. GP brands the integrated stack as Nucleus Codec; the underlying compression IP is AtomBeam's.
3. Nucleus Hub — the local codec control hub that aggregates receipt chains from field devices, data centers, and edge nodes. It runs four environmental receipt chains (water, noise, air, power) and bridges them into a sovereign domain hash per epoch.
4. SpiderClaw — an on-device AI governance agent. SpiderClaw V2 runs on edge hardware (including Raspberry Pi clusters) as the local inference quality gate. It includes RAG, Model Shootout, Jobs, RelayChat, and ContextMeter workloads.
5. GP-RTOS — a real-time OS governance wrapper proven on a FreeRTOS POSIX simulator (5/5 PASS). It schedules safety-critical tasks as bounded real-time workloads so receipt generation never silently skips. On-target embedded deployment is a partner step.

Guardian QS is the nuclear decommissioning and industrial project management SaaS. It includes: project controls (EVM/earned value), BOQ tracking, risk register, loop datasheets, SCADA tag register, motor assets, OEE, CMMC compliance hub (CMMC L1 99% / L2 mapped), FedRAMP mapping (~88–93% ceiling), NERC CIP evidence chains (89–90%), and a watchdog AI that monitors all modules simultaneously.

Verified Legal AI is the legal document drafting and verification product with VeriGate-anchored audit receipts on every document run.

GP's AI is branded as Kojie. The offline edition runs any OpenAI-compatible local model (Ollama with llama3.1, phi-3-mini, mistral-7b, gemma2b) with zero cloud dependency.
`.trim(),
  },

  verigate: {
    topics: [
      "verigate", "video verification", "image verification", "document verification",
      "crta", "hash chain", "frame hash", "tamper", "merkle", "temporal anchor",
      "video anchor", "image anchor", "hash-agile",
    ],
    title: "VeriGate Cryptographic Verification",
    content: `
VeriGate is GP's cryptographic verification engine. It anchors video, image, and document integrity at creation time so tampering is provable later without trusting any intermediary.

Video verification uses five anchor layers: (A) per-codec-stream hash, (B) GOP-level Merkle tree, (C) frame-gap temporal anchor, (D) frame-boundary receipt, (E) CRTA (Cryptographic Receipt and Temporal Anchor) seal. Any edit between anchor points creates a detectable gap in the chain.

Image verification uses three layers: (A) pHash perceptual fingerprint, (B) sha256 pixel-exact hash, (C) Merkle root across image tiles. Together they catch both exact copies and near-duplicate manipulations.

Document verification chains every document run to a runId and inputHash before the manifest is sealed. The ABA, NIST, and EU AI Act regulatory evidence bundle is generated per run.

CRTA is the core primitive: a cryptographic receipt with a monotonic timestamp that fails closed if the epoch window closes before the receipt is sealed. A receipt that doesn't close in time fails explicitly — it never silently passes.

Hash-Agile CRTA (HACR, PCM-XL) supports SHA-256, SHA-384, and SHA-512 simultaneously so the chain survives a future hash deprecation without re-anchoring historical records. CNSA 2.0 compliant.

VeriGate has a Clerk-gated demo page. The /verigate route is the canonical specification page. Audit packages are downloadable as ZIP archives containing the full receipt chain.
`.trim(),
  },

  pcm_rtos_neurpac: {
    topics: [
      "pcm", "pcm^rtos", "neurpac", "codec", "compression", "atombeam",
      "nucleus", "nucleus codec", "codebook", "encoder", "decoder",
      "40%", "65%", "server reduction", "bandwidth reduction",
      "rtos", "real-time", "freertos", "safertos", "vxworks", "qnx",
    ],
    title: "PCM^RTOS / Nucleus Codec and GP-RTOS",
    content: `
PCM^RTOS is Guardian Posse's real-time codec governance wrapper. It integrates compression technology developed by AtomBeam (inventor Chris Grauel / Ark-Tos) and wraps it with RTOS-level receipt governance. GP brands the integrated stack as the Nucleus Codec; the underlying compression IP is AtomBeam's.

The Nucleus Codec achieves 40–65% server count reduction by compressing active data streams so fewer servers are needed to carry the same load. The primary compaction claim is >90% (bit-level) on narrow-band IoT sensor streams under favorable conditions; the 40–65% server reduction figure is the honest real-world data center impact.

PCM^RTOS adds four policy gates to every codec epoch:
- TSOV (Task-Scope Overlap Validation): receipt scope matches the measured resource; a water epoch cannot seal a carbon reading.
- ISRI (Input Sanitization Receipt Issuance): out-of-range sensor readings fail closed, never silently pass.
- MSOV (Model-State Oversight Validation): no cross-boundary write during an epoch; measurement and receipt execute in the same task sandbox.
- TPRF (Timestamp Proof of Receipt Finality): timestamp is bound at measurement time; PUE or WUE cannot be post-dated in the chain.

GP-RTOS is proven on a FreeRTOS POSIX simulator (5/5 PASS). It also has harnesses for VxWorks (simulated) and QNX (simulated loopback IPC). On-target embedded certification and safety certification are partner-owned deployment steps.

Nucleus runs the local codec control hub at encoder port 7340 / decoder port 7341. The build-codebook.sh script generates the .nucleus/codebook.json. NucleusStatus on the dashboard shows start/stop controls (superadmin only).

The PCM Integration Testbed at /neurpac-testbed contains 110 total runners (73 Nucleus Codec + 37 rtosPCM).
`.trim(),
  },

  spiderclaw: {
    topics: [
      "spiderclaw", "spider claw", "local ai", "on-device", "rag", "shootout",
      "model shootout", "relay chat", "context meter", "edge ai", "offline ai",
      "governed agent", "fam-goa", "fam-sc2", "spiderclaw v2",
    ],
    title: "SpiderClaw On-Device AI Governance",
    content: `
SpiderClaw is GP's on-device AI governance agent. It runs on edge hardware — including Raspberry Pi 5 clusters — as the local inference quality gate, completely independent of cloud connectivity.

SpiderClaw V2 (FAM-SC2 GP-#1255–#1263) adds cross-platform sovereignty: it operates inside Faraday cages, submarine housings, and RF-denied environments. It includes five core workloads:
- RAG (Retrieval-Augmented Generation): queries a local document store and returns citations. Uses llama.cpp with a quantized model.
- Model Shootout: benchmarks two local models head-to-head on the same prompt so operators can select the best model for their hardware.
- Jobs: queues and schedules batch inference jobs with priority levels and receipt tracking.
- RelayChat: a secure, receipt-chained chat interface that relays through the GP relay network when connectivity is available.
- ContextMeter: measures and reports the available context window for the running model, adapting prompt construction accordingly.

FAM-GOA (GP-#1085–#1124) covers 40 inventions in the Governed Offline Agent chain: sovereign offline AI deployment, on-device governance, disconnected relay chains, Isabelle formal harness integration, and the GP-RTOS-governed inference task model.

FAM-DOB (GP-#1105–#1114) is the Deferred Offline Build sub-family within FAM-GOA. It covers the complete chain from daily operations briefing synthesis (DOBS) through the space-constrained Isabelle install protocol. Key inventions: DOBF (deferred-fetch bootstrapper that gates on disk space before starting any download), DOBSC (space-constrained bootstrap protocol — pre-verifies SHA-256 and free space before extracting, aborting cleanly rather than leaving partial extractions), DOBV (connects GP's own SMT/source-audit harness to Isabelle without requiring Isabelle at build time), DOBIA (honest partial-coverage mode when Isabelle is absent), and DOBSD (9-root Merkle sovereignty declaration closing the chain). The harness produces two compliance artifacts: OPHV-CR (per-run proof receipt) and DOBSD-CR (node sovereignty declaration).

When running as a Pi Edge AI node, SpiderClaw is the quality gate: it scores inference output before the CRTA receipt is sealed, routes failed quality checks to a secondary model or raises an alert, and maintains a local RAG context from field documents. No data is sent to a central server — SpiderClaw governs locally and reports the receipt hash to Nucleus.

Supported quantized models on Pi 5 (8 GB): Phi-3 mini (3.8B, ~8 tok/s), Llama 3.1 8B Q4 (~4 tok/s), Mistral 7B Instruct (~5 tok/s), Gemma 2B (~12 tok/s). Speeds are estimates on Q4_K_M quantization; actual throughput depends on thermal conditions.
`.trim(),
  },

  fam_chains: {
    topics: [
      "fam", "patent chain", "receipt chain", "gp-#", "invention", "patent",
      "fam-dce", "fam-dac", "fam-pct", "fam-sc2", "fam-mnt", "fam-qpcm",
      "fam-goa", "fam-lcc", "fam-smc", "fam-fs", "fam-kev", "fam-c2",
      "fam-ato", "fam-nc", "fam-fr", "fam-ev", "fam-ca", "fam-rbac",
      "fam-ctf", "fam-gga", "fam-sat", "fam-hrc", "fam-dac",
    ],
    title: "FAM Patent Chain Families",
    content: `
Guardian Posse organizes patents into named families (FAM-*). All patents were submitted 2026-07-07 (stage: submitted — not yet granted or pending; filing record in ARCHITECTURE.md).

Key families by domain:

Infrastructure & Data Center:
- FAM-DCE (GP-#1246–#1254): Data Center Environmental Chain — Water/DCWC-CR, Noise/FANR-CR, Air/CARB-CR, Power/PUEC-CR, bridge DCESD-CR. 9 receipts.
- FAM-KEV (GP-#1125–#1134): CISA KEV ingest, control map, scorecard, attestation badge.

Edge & Field Devices:
- FAM-PCT (GP-#1264–#1271): Pi³ Telemetry Mesh — Pi field agents, ingest, SSE, nodes, packets, install scripts.
- FAM-SC2 (GP-#1255–#1263): SpiderClaw V2 cross-platform sovereignty.
- FAM-MNT (GP-#1219–#1226): MINT Networking — L3 switch governance, teal sidebar.
- FAM-DAC (GP-#1203–#1210): Drone Autonomous Communications Chain — RF mesh, car rolling relay, EW evidence.
- FAM-GOA (GP-#1085–#1124): Governed Offline Agent — 40 inventions, offline AI deployment, Isabelle harness.

Communications & Comms Sovereignty:
- FAM-SMC (GP-#1161–#1170): Sovereign Messenger C2 Chain.
- FAM-LCC (GP-#1171–#1178): Linac Communications Chain.
- FAM-SAT / FAM-HRC (GP-#1179–#1194): Satellite and Human-Robot Comms chains.
- FAM-FS (GP-#1151–#1160): Frequency Sovereignty Suite.

AI Governance:
- FAM-GGA (GP-#1195–#1202): Gov^rnd Agent Governance Attestation Chain.
- FAM-CTF (GP-#1211–#1218): Character of True Friendship — first values chain.
- FAM-QPCM (GP-#1141–#1150): Guardian QS PCM^RTOS Nuclear D&D Chain.

Compliance & Evidence:
- FAM-NC, FAM-FR, FAM-EV, FAM-CA, FAM-NC2, FAM-PL: NERC CIP and FedRAMP evidence chains.
- FAM-ATO (GP-#995–#1004): Continuous ATO Assessment Package.
- FAM-L1 (GP-#1055–#1064): CMMC Level 1 Evidence Chain.
- FAM-AIPT (GP-#1035–#1044): AI Governance Pen Test Chain.

Total families: 50+. Total inventions: 1300+. All submitted 2026-07-07.
`.trim(),
  },

  compliance_posture: {
    topics: [
      "cmmc", "fedramp", "nerc cip", "soc2", "nist", "compliance", "score",
      "assessment", "readiness", "ato", "continuous ato", "fips", "nist sp 800",
      "iec 62443", "nrc", "doe", "isc2", "cisa", "cpg",
    ],
    title: "GP Compliance Posture — Honest Scores",
    content: `
Guardian Posse compliance scores are honest self-assessments with ceilings documented. They are not certifications. Third-party audits are the partner/customer step to convert these to certified postures.

Current honest score ceilings:
- CMMC Level 1: 99% (99/110 practices mapped with evidence).
- CMMC Level 2: Mapped, evidence guide in progress. Full L2 certification requires a C3PAO audit.
- FedRAMP Moderate: ~88–93% ceiling (CA 82→90%, AC/SC/SI families near ceiling). Authorization requires a 3PAO and ATO package — the GP ATO assessment package (FAM-ATO) structures that work.
- NERC CIP: 89–90% (CIP-005/009/011/013 at 97–99%; ceiling achieved on available evidence).
- NIST AI RMF: ~96–98%.
- CISA CPG: ~93–96%.
- CIS Controls: ~93–96% (IG2 92–95%, IG3 74–85%).
- SOC 2: Org-layer controls mapped (CC1/CC2/CC3/CC5/CC6/CC9) via FAM-MELO. Type II requires an external auditor.

CMMC Level 1 evidence lives at /cmmc-evidence. The CMMC readiness dashboard at /cmmc-l1 shows 99% with an honest ceiling note. NERC CIP evidence chains are in the FAM-NC/FR/NE/NC2 families.

The formal proofs posture: the SMT machine-check (Z3) covers the arithmetic core only. The canonical phrase is "arithmetic core machine-checked by SMT (Z3)". Isabelle proofs are source-auditable (PROOFS_ALLOW_MISSING_ISABELLE=1 gate). These are not full formal verification of the entire system.

FIPS: the enclave uses HMAC-SHA-256 keyed audit records. FIPS 140-2/3 validation of the cryptographic module is a deployment step requiring NIST-certified lab testing.
`.trim(),
  },

  offline_edition: {
    topics: [
      "offline", "offline edition", "local model", "ollama", "self-hosted",
      "air gap", "disconnected", "on-prem", "install", "installer",
      "ai_provider_default", "ai_local", "local inference", "phi-3", "llama",
      "mistral", "gemma", "quantized",
    ],
    title: "Offline / Local-Model Edition",
    content: `
The GP Offline Edition runs all AI features against a local model server (Ollama, LM Studio, or mlx_lm.server) using the OpenAI-compatible /v1/chat/completions API shape. Setting AI_PROVIDER_DEFAULT=local in the environment switches every AI route to the local endpoint with zero code changes.

Local model configuration environment variables:
- AI_LOCAL_BASE_URL: base URL of local model server (default: http://localhost:11434/v1)
- AI_LOCAL_API_KEY: API key for local server (default: "ollama" — Ollama ignores it but most SDKs require the header)
- AI_LOCAL_MODEL: model name to use (default: "llama3.1")
- AI_LOCAL_TIMEOUT_MS: per-request timeout override in milliseconds
- AI_PROVIDER_DEFAULT: set to "local" to activate local-model mode

Admin-configurable timeout: the ai_local_timeout_ms platform setting (stored in platform_settings table under __global__ owner) overrides AI_LOCAL_TIMEOUT_MS without requiring a restart. Changes propagate within 15 seconds.

Recommended models for different hardware:
- Raspberry Pi 5 (8 GB): Phi-3 mini 3.8B Q4 (~8 tok/s), Gemma 2B (~12 tok/s)
- Raspberry Pi 5 cluster (2–4 nodes): Llama 3.1 8B Q4 (~4 tok/s), Mistral 7B Instruct (~5 tok/s)
- x86 server (16+ GB RAM): Llama 3.1 8B, Mistral 7B, or larger quantized variants

Local models produce shorter, less citation-dense responses than GPT-5. The nuclear-dd-knowledge.ts knowledge base injects NUREG/CFR regulatory context when the local model is active to compensate for missing training data.

The offline installer (install.sh for Linux/macOS, install-windows.ps1 for Windows) sets up PostgreSQL, Node.js, and the full GP stack without internet access after the initial download. It reads AI_PROVIDER_DEFAULT and AI_LOCAL_MODEL from .env.offline.

SpiderClaw runs on-device as the AI governance layer for edge deployments. It maintains a local RAG context from field documents and quality-gates inference output before the CRTA receipt is sealed.

GP-RTOS governs every inference task as a bounded real-time workload — if the inference doesn't complete before the epoch closes, the task fails closed. It never silently produces an unattested output.
`.trim(),
  },

  pi_edge_ai: {
    topics: [
      "raspberry pi", "pi cluster", "pi 5", "pi edge", "pi ai", "pi governance",
      "pi telemetry", "pi field", "edge inference", "sovereign inference",
      "disconnected ai", "field ai", "fam-pct", "pi3",
    ],
    title: "Pi Sovereign Edge AI Inference",
    content: `
Raspberry Pi 5 clusters running quantized models via Ollama provide fully sovereign AI inference — zero cloud dependency, zero data exfiltration, zero network requirement after the model is loaded.

The Pi Edge AI stack:
1. Pi 5 cluster running Ollama local model server (Phi-3 mini, Llama 3.1 8B Q4, Mistral 7B, Gemma 2B)
2. GP-RTOS scheduling each inference as a bounded real-time task with a hard deadline
3. SpiderClaw V2 as the on-device governance layer — quality-gates output before receipt issuance
4. CRTA receipt sealing every inference output — monotonic epoch timestamp, fails closed if epoch misses
5. Nucleus Hub aggregating CRTA receipts from field Pi clusters into a sovereign domain hash

GP-RTOS adds four policy gates to every inference epoch (TSOV, ISRI, MSOV, TPRF) — the same gates used for codec and environmental receipt chains, applied to AI inference.

Use cases:
- Field inspection AI: Pi camera + Phi-3 mini classifies site observations on-device. Receipt chains to Nucleus. No cloud exposure for sensitive site imagery.
- Voice-to-action: Whisper.cpp transcribes voice commands locally. Llama 3.1 routes them to GP-RTOS tasks. Receipt proves the command was parsed as intended.
- Disconnected compliance: SpiderClaw RAG queries NIST/CMMC regulatory documents stored locally — no internet required.
- Submarine/air-gap: Full inference stack fits in a hardened Pi 5 enclosure. Works inside Faraday cages, underwater housings, and RF-denied environments.

Patent coverage: FAM-GOA (GP-#1085–#1124) — 40 inventions covering sovereign offline AI. FAM-PCT (GP-#1264–#1271) — Pi³ telemetry mesh. SpiderClaw Local AI — 5 inventions (RAG/Shootout/Jobs/RelayChat/ContextMeter).

Honest posture: quantized 4–8B models give shorter responses than GPT-5. GP-RTOS portability is proven on a FreeRTOS POSIX simulator (5/5 PASS); on-target embedded deployment is a partner step. Speed figures are reference estimates under Q4_K_M quantization; actual throughput depends on thermal conditions and concurrent task load.
`.trim(),
  },

  relay_network: {
    topics: [
      "relay", "gp relay", "relay chat", "sovereign messenger", "relay network",
      "relay operator", "relay jwt", "relay id", "zapier", "gp-relay",
    ],
    title: "GP Relay Network",
    content: `
The GP Relay Network provides encrypted, receipt-chained message relay for deployments that need connectivity without direct cloud access. It operates as a sovereign communication layer between field devices, Pi clusters, and the Nucleus Hub.

Key relay concepts:
- GP_RELAY_ID and GP_RELAY_JWT_SECRET: credentials provisioned at install time and written to .env.offline by the persistRelayCredentials bootstrap function.
- forceProvision + activateWithCredentials: exported relay bootstrap functions for new deployments.
- Zapier endpoint: POST /api/relay/zapier/activate accepts a Bearer-token for automation-triggered relay provisioning.

The Sovereign Messenger C2 chain (FAM-SMC, GP-#1161–#1170) covers 10 inventions in the secure comms space: VeriGate-signed messages, relay routing, AI-governed message classification, secure C2 link, command channels, and key ownership.

The Frequency Sovereignty Suite (FAM-FS, GP-#1151–#1160) covers 10 inventions for RF-sovereign communications: spectrum hop, adaptive jamming rejection, link persistence, noise cancellation, and secure comms sovereignty.

SpiderClaw RelayChat is the on-device relay chat interface — it queues messages locally when the relay is unreachable and flushes them in receipt order when connectivity is restored. The "mesh never forgets" invariant.
`.trim(),
  },

  guardian_qs_features: {
    topics: [
      "project controls", "evm", "earned value", "boq", "bill of quantities",
      "risk register", "loop datasheet", "scada", "tag register", "motor asset",
      "oee", "watchdog", "triad", "kojie triad", "ai insight", "nuclear",
      "decommissioning", "d&d", "nrc", "doe", "marssim", "alara",
      "project management", "schedule", "dcma", "bfs", "regulatory",
    ],
    title: "Guardian QS Platform Features",
    content: `
Guardian QS is a nuclear decommissioning and industrial project management SaaS platform. It is the primary product surface for most users.

Core project management modules:
- Project Controls: EVM (Earned Value Management) tracking planned value, earned value, and change orders. Includes SPI, CPI, and schedule variance metrics.
- BOQ (Bill of Quantities): line-item tracking with completion percentages, quantities, and unit costs.
- Risk Register: probability × impact matrix with mitigation actions and risk heat maps.
- Loop Datasheets: instrument loop tracking with tag names, ranges, fail states, and calibration data (ISA/IEC format).
- SCADA Tag Register: PLC/SCADA tag register with protocol addresses, update rates, and I/O type.
- Motor Assets: motor and drive register with HP ratings, VFD specs, FLA, and operational status.
- OEE (Overall Equipment Effectiveness): availability × performance × quality tracking.

AI features:
- Kojie AI (quick-ask): inline follow-up Q&A on any page, grounded in the user's project data.
- Triad Intelligence Engine: the most powerful AI analysis feature — cross-module synthesis with regulatory mapping and schedule health scoring.
- Watchdog: autonomous AI monitor that watches all modules simultaneously and surfaces cross-module insights.
- Document Assist: AI drafting for NRC submittals (PSDAR, LTP, FSSR, HSA, 10 CFR 50 documents) with local-model support.
- Nuclear D&D Knowledge Base: injected NUREG/CFR context for local models covering MARSSIM, ALARA, FSS, DCGL, NRC decommissioning regulations.

DCMA schedule health: 14-point analysis on project schedules. Nuclear regulatory compliance mapper: 20-pattern keyword mapper on activity names generating NRC citations and a RegCompliancePanel.

Compliance Hub (/compliance-hub): aggregates CMMC L1, NERC CIP, FedRAMP, NIST AI RMF, SOC 2 readiness scores with evidence chain links.
`.trim(),
  },

};

// ─── Topic detector ──────────────────────────────────────────────────────────

/**
 * Scan the user message + conversation context for GP-specific keywords and
 * return the matching block keys. Returns empty array when nothing matches.
 */
export function detectGpTopics(text: string): string[] {
  const normalized = text.toLowerCase();
  const matched: string[] = [];
  for (const [key, block] of Object.entries(GP_BLOCKS)) {
    if (block.topics.some(t => normalized.includes(t))) {
      matched.push(key);
    }
  }
  // Always include platform_overview for very short or general queries when
  // no other block matched — the model needs at least minimal GP context.
  if (matched.length === 0 && normalized.length < 200) {
    matched.push("platform_overview");
  }
  return matched;
}

/**
 * Build the knowledge context string to prepend to a system prompt.
 *
 * Pass `maxBlocks` to limit total injected content (default: 3).
 * Returns empty string when `blockKeys` is empty — so callers can safely
 * do `systemPrompt + buildGpKnowledgeContext(...)` with no conditional.
 */
export function buildGpKnowledgeContext(
  blockKeys: string[],
  opts: { maxBlocks?: number } = {},
): string {
  if (blockKeys.length === 0) return "";
  const max = opts.maxBlocks ?? 3;
  const selected = blockKeys.slice(0, max);
  const sections = selected.map(key => {
    const block = GP_BLOCKS[key];
    if (!block) return "";
    return `[GP Knowledge: ${block.title}]\n${block.content}`;
  }).filter(Boolean);
  if (sections.length === 0) return "";
  return "\n\n--- Guardian Posse Platform Knowledge (injected for local model) ---\n" +
    sections.join("\n\n") +
    "\n--- End GP Knowledge ---";
}

/**
 * Convenience: detect topics from a message and immediately build the context
 * string. Use this in routes that don't need the topic list separately.
 */
export function injectGpKnowledge(
  userMessage: string,
  opts: { maxBlocks?: number; forceLocal?: boolean; isLocal?: boolean } = {},
): string {
  // Only inject for local-model requests; hosted GPT-5 has enough context.
  if (!opts.forceLocal && !opts.isLocal) return "";
  const topics = detectGpTopics(userMessage);
  return buildGpKnowledgeContext(topics, opts);
}
