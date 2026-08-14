/**
 * @workspace/nucleus-pcm
 *
 * PCM Geometric Math Card orchestration layer for NeurPac.
 *
 * Ten PCM innovations wired into a composable pipeline:
 *   PCM-I    WearOracle           — cell fatigue as codebook retraining signal
 *   PCM-II   PhaseCoherence       — KWW decay as physical LSTM forget gate
 *   PCM-III  DualPortIsolation    — hardware-enforced asymmetric codebooks
 *   PCM-IV   PUFKeyManager        — fabrication-variance CRTA key seed
 *   PCM-V    EvolutionEngine      — in-PCM online VQ without CPU/network
 *   PCM-VI   NormBinder           — Hamming-weight-bound CRTA chain
 *   PCM-VII  AnalogCodec          — continuous resistance interpolation codec
 *   PCM-VIII GeodesicTileNetwork  — Voronoi-partitioned humanoid tile network
 *   PCM-IX   WearGatedEvolution   — (I×V) wear health gate on centroid election
 *   PCM-X    TemporalNormGate     — (II×VI) KWW-contracted norm threshold
 *
 * Quick start:
 *   import { createSurrogateOrchestrator } from "@workspace/nucleus-pcm";
 *
 *   const orch = createSurrogateOrchestrator(myNeurPacSdk);
 *   const result = await orch.encode(sourceBlock);
 *   console.log(result.enhancements);  // which PCM innovations applied
 */

// Main orchestrator + factories
export {
  NeurPacPCMOrchestrator as NucleusPCMOrchestrator,
  NeurPacPCMOrchestrator,                            // backward-compat alias
  createSurrogateOrchestrator,
  createHumanoidOrchestrator,
  createDataCenterOrchestrator,
} from "./orchestrator.js";

// Innovation modules (individually importable)
export {
  WearOracle,
  PhaseCoherence,
  DualPortIsolation,
  PUFKeyManager,
  EvolutionEngine,
  NormBinder,
  AnalogCodec,
  GeodesicTileNetwork,
  WearGatedEvolution,
  TemporalNormGate,
} from "./innovations.js";

// PCM-XV: Geometric Centroid Quantization — Invention #34
export {
  gcq,
  gcqBestOfN,
  gcqClusterStats,
  bitwiseMajorityCentroid,
  totalDistortion,
} from "./gcq.js";
export type { GcqConfig, GcqResult, GcqClusterStats } from "./gcq.js";

// PCM-XVI: Quaternion VQ-VAE on S³ — Invention #35
export {
  QVQCodebook,
  qNormalize,
  qDot,
  geodesicDist,
  tangentProjector,
  frechetMeanQuaternion,
} from "./quaternionVqVae.js";
export type {
  Quaternion,
  QvqConfig,
  QvqQuantizeResult,
  QvqFitResult,
  QvqLossComponents,
} from "./quaternionVqVae.js";

// PCM-XVII: Automorphism-Preserving Write Rotation — Invention #36
export {
  ApwrWearLevelTable,
  heapDepth,
  leftChild,
  rightChild,
  subtreeIndices,
} from "./apwr.js";
export type { ApwrConfig, ApwrSwapEvent, ApwrStats } from "./apwr.js";

// PCM-XVIII: Temporal Residual PCM — Invention #38
export {
  trpProcess,
  trpCoherence,
  computeResidual,
  linfNorm,
  createTrpState,
} from "./temporalResidualPcm.js";
export type {
  TrpConfig,
  TrpVerdict,
  TrpFrameResult,
  TrpState,
} from "./temporalResidualPcm.js";
export { DEFAULT_TRP_CONFIG } from "./temporalResidualPcm.js";

// PCM-XIX: Perceptual Quality Attestation — Invention #39
export {
  pqaAttest,
  pqaGate,
  computePqaTag,
  computePsnr,
  computeSimplifiedSsim,
} from "./perceptualQualityAttestation.js";
export type {
  PqaConfig,
  PqaVerdict,
  PqaResult,
} from "./perceptualQualityAttestation.js";
export { DEFAULT_PQA_CONFIG } from "./perceptualQualityAttestation.js";

// PCM card hardware interface + surrogate
export { PCMSurrogateCard, kwwDecay, hammingDistance, hammingWeight } from "./pcm-card.js";
export type { PCMGeometricCard } from "./pcm-card.js";

// All types
export type {
  // Nucleus names (preferred — defined in types.ts)
  NucleusSourceBlock,
  NucleusCodeword,
  NucleusSdkMinimal,
  // Backward-compat aliases (also in types.ts — internal files still use NeurPac names)
  NeurPacSourceBlock,
  NeurPacCodeword,
  NeurPacSdkMinimal,
  // PCM card
  PCMMode,
  GeometricLookupResult,
  // PCM-I
  WearProfile,
  CellWearEntry,
  WearOracleDecision,
  // PCM-II
  PhaseCoherenceConfig,
  PhaseCoherenceState,
  TemporallyWeightedBlock,
  // PCM-III
  DualPortIsolationResult,
  // PCM-IX
  WearRejectedCandidate,
  WearGatedResult,
  // PCM-X
  TemporalNormGateResult,
  // PCM-IV
  PUFEnrollmentData,
  PUFDerivedKey,
  // PCM-V
  EvolutionCandidate,
  EvolutionResult,
  // PCM-VI
  NormBinding,
  // PCM-VII
  AnalogCodeword,
  // PCM-VIII
  JointTile,
  TileRouteResult,
  // Orchestrator
  PCMOrchestratorConfig,
  EnhancedEncodeResult,
  MaintenanceReport,
} from "./types.js";

export { DEFAULT_PCM_CONFIG } from "./types.js";

// Toben SDK adapter — the swap point for real codebooks
export { TobenSdkAdapter, createTobenC2Adapter } from "./toben-adapter.js";
export type { TobenAdapterConfig, TobenConnectionStatus } from "./toben-adapter.js";

// PCM-XX: Rate-Quality Attestation (RQA, GP-#40)
export {
  computeCompressionRatio,
  psnrFloor,
  rqaGate,
  computeRqaTag,
  rqaAttest,
  DEFAULT_RQA_CONFIG,
} from "./rateQualityAttestation.js";
export type { RqaConfig, RqaVerdict, RqaResult } from "./rateQualityAttestation.js";

// PCM-XXI: GOP Boundary Commitment (GBC, GP-#41)
export {
  createGbcState,
  buildGbcMerkle,
  gbcSequenceGate,
  gbcProcess,
} from "./gopBoundaryCommitment.js";
export type { GbcState, GbcVerdict, GbcResult } from "./gopBoundaryCommitment.js";

// PCM-XXII: Transcoding Provenance Receipt (TPR, GP-#42)
export {
  tprQualityGate,
  computeTprTag,
  buildTpr,
  verifyTpr,
  DEFAULT_TPR_CONFIG,
} from "./transcodingProvenanceReceipt.js";
export type { TprConfig, TprVerdict, TprReceipt } from "./transcodingProvenanceReceipt.js";

// PCM-XXIII: Cross-Stream Temporal Binding (CSTB, GP-#43)
export {
  buildSyncMerkle,
  computeJitter,
  computeCstbTag,
  bindStreams,
  DEFAULT_CSTB_CONFIG,
} from "./crossStreamTemporalBinding.js";
export type { CstbConfig, CstbStreamEntry, CstbVerdict, CstbReceipt } from "./crossStreamTemporalBinding.js";

// PCM-XXIV: Wear-Rotation Coherence Gate (WRCG, GP-#44)
export { wornIndexSet, gateApwrEpoch } from "./wearRotationCoherenceGate.js";
export type { WrcgDecision, WrcgVeto, WrcgGateResult } from "./wearRotationCoherenceGate.js";

// PCM-XXV: Quantization Provenance Binding (QPB, GP-#46, evidence family J)
export {
  QuantizationProvenanceChain,
  verifyQpbChain,
  QPB_GENESIS_TAG,
} from "./quantizationProvenanceBinding.js";
export type {
  QpbVerdict,
  QpbBinding,
  QpbReceipt,
  QpbConfig,
} from "./quantizationProvenanceBinding.js";

// PCM-XXVI: PUF-Keyed Port Isolation (PKPI, GP-#48)
export { derivePortKey, pkpiTag, pkpiVerify } from "./pufKeyedPortIsolation.js";
export type { PkpiPort, PkpiTagInput } from "./pufKeyedPortIsolation.js";

// PCM-XXVII: Triple Retention-Wear Coherence Gate (TRWCG, GP-#50)
export { trwcgGate } from "./tripleRetentionWearCoherenceGate.js";
export type { TrwcgDecision, TrwcgInput, TrwcgResult } from "./tripleRetentionWearCoherenceGate.js";

// PCM-XXVIII: Analog-Digital Norm Bridge (ADNB, GP-#51)
export {
  levelIndex,
  computeAdnbBinding,
  quantizationStepBound,
  withinQuantizationBound,
  buildAdnbMaterial,
  computeAdnbTag,
  verifyAdnbTag,
} from "./analogDigitalNormBridge.js";
export type { AdnbBinding } from "./analogDigitalNormBridge.js";

// PCM-XXIX: Geodesic Port-Bound Tile Attestation (GPBTA, GP-#52)
export {
  GPBTA_PORT_SPLIT,
  portSplitIndex,
  classifyTilePort,
  gateTileRoute,
} from "./geodesicPortBoundTileAttestation.js";
export type {
  TilePortClass,
  GpbtaMode,
  GpbtaDecision,
  GpbtaGateResult,
} from "./geodesicPortBoundTileAttestation.js";

// PCM-XXX: PUF Entropy-Gated Key Admission (PEGKA, GP-#53)
export {
  admitKey,
  admittedAtFloor,
  buildPegkaMaterial,
  PEGKA_DEFAULT_FLOOR_BITS,
} from "./pufEntropyGatedKeyAdmission.js";
export type { PegkaAdmission } from "./pufEntropyGatedKeyAdmission.js";

// PCM-XXXI: Geodesic-Gated Evolution Veto (GGEV, GP-#54)
export {
  classifyPatternOwnership,
  gateEvolutionCandidate,
  gateEvolutionCandidates,
} from "./geodesicGatedEvolutionVeto.js";
export type {
  PatternOwnership,
  GgevDecision,
  GgevGateResult,
  GgevBatchResult,
} from "./geodesicGatedEvolutionVeto.js";

// PCM-XXXII: PCM Compliance Evidence Binding (PCEB, GP-#55)
export {
  classifyClaim,
  ComplianceEvidenceChain,
  verifyPcebChain,
  PCEB_GENESIS_TAG,
} from "./pcmComplianceEvidenceBinding.js";
export type {
  ComplianceRelevance,
  PcebClassification,
  ComplianceEvidenceClaim,
  PcebReceipt,
  PcebBindResult,
  PcebConfig,
} from "./pcmComplianceEvidenceBinding.js";

// PCM-XXXVI: PQC LLM Provenance Chain (PLPC, GP-#56)
export {
  PLPC_ALG,
  PLPC_GENESIS_TAG,
  buildPlpcMaterial,
  signPlpcReceipt,
  verifyPlpcReceipt,
  verifyPlpcChain,
  generatePlpcKeypair,
} from "./pqcLlmProvenanceChain.js";
export type {
  PlpcEntry,
  PlpcReceipt,
  PlpcVerifyVerdict,
  PlpcVerifyResult,
} from "./pqcLlmProvenanceChain.js";

// PCM-XXXVII: LLM Weight Quantization Provenance (LWQP, GP-#57)
export {
  LWQP_GENESIS_TAG,
  hashCodebook,
  gateDistortion,
  buildLwqpMaterial,
  quantizeAndBind,
  signLwqpReceipt,
  verifyLwqpReceipt,
  verifyLwqpChain,
  binarizeFloatBlocks,
  dequantizeBlock,
  quantizeCheckpointTensor,
} from "./llmWeightQuantizationProvenance.js";
export type {
  LwqpVerdict,
  LwqpEntry,
  LwqpReceipt,
  LwqpVerifyVerdict,
  LwqpVerifyResult,
  BinarizeConfig,
  BinarizeResult,
  QuantizeTensorResult,
} from "./llmWeightQuantizationProvenance.js";

// Real safetensors checkpoint reader — production input for LWQP
export {
  parseSafetensorsHeader,
  readSafetensorsTensor,
  listSafetensorsTensors,
} from "./safetensors.js";
export type {
  SafetensorsDtype,
  SafetensorsTensorMeta,
  SafetensorsFile,
} from "./safetensors.js";

// LWQP integration layer — one-call SDK surface for third-party consumers
export {
  generateLwqpKeypair,
  bytesToHex,
  hexToBytes,
  inspectCheckpoint,
  verifySafetensorsCheckpoint,
  verifyLwqpReceiptHex,
} from "./lwqpIntegration.js";
export type {
  LwqpKeypair,
  CheckpointCheckpointOptions,
  CheckpointCheckReport,
} from "./lwqpIntegration.js";

// LWQP compliance evidence — maps a receipt to named AI/ML supply-chain standards
export {
  buildLwqpComplianceEvidence,
  summarizeLwqpComplianceEvidence,
} from "./lwqpComplianceEvidence.js";
export type { EvidenceStatus, LwqpEvidenceItem } from "./lwqpComplianceEvidence.js";

// PCM-XXXVIII: Document Compaction & Redaction Attestation (DCRA, GP-#58)
export {
  flagAndRedact,
  compactText,
  decompactText,
  computeDcraTag,
  dcraAttest,
  DEFAULT_DCRA_CONFIG,
} from "./documentCompactionRedactionAttestation.js";
export type {
  DcraCategory,
  DcraFlag,
  DcraRedactionResult,
  DcraCompactionResult,
  DcraVerdict,
  DcraConfig,
  DcraResult,
} from "./documentCompactionRedactionAttestation.js";

// On-prem legal document pipeline — DCRA + PLPC composed into one SDK call
export {
  signLegalDocumentPipeline,
  generateLegalPipelineKeypair,
} from "./legalDocumentPipelineIntegration.js";
export type {
  LegalDocumentPipelineInput,
  LegalDocumentPipelineResult,
} from "./legalDocumentPipelineIntegration.js";

// NOTE: PCM-XXXIX (Local Cryptographic Safety Suite, GP-#59) is intentionally
// NOT exported from this barrel. It uses node:crypto's Ed25519/AES-GCM APIs
// directly, which are not browser-shimmed — bundling it into this file breaks
// every browser client that imports from "@workspace/nucleus-pcm" (Vite
// externalizes node:crypto and the module throws at runtime on first use).
// Server-only code should import it from "@workspace/nucleus-pcm/server".

// PCM-XL: Hash-Agile CRTA (HACR, GP-#60) — algorithm-tagged, additive-only
// HMAC-SHA256/384/512 tag migration layer. Uses Web Crypto's `crypto.subtle`
// (not node:crypto), so — unlike LCSS above — this IS browser-safe.
export {
  hacrTag,
  verifyHacrTag,
  isCnsa2Strength,
  HACR_ALGORITHMS,
} from "./hashAgileCrta.js";
export type { HacrAlgId } from "./hashAgileCrta.js";

// PCM-OT-I: PLC Firmware Anchor (PFA) — OT/ICS Bridge innovation
export { PlcFirmwareAnchor } from "./otPlcFirmwareAnchor.js";
export type {
  PlcFirmwareEnrollment,
  EcoOpenReceipt,
  EcoApproveReceipt,
} from "./otPlcFirmwareAnchor.js";

// PCM-OT-II: Engineering Workstation Change Receipt (EWCR) — OT/ICS Bridge
export { EwsChangeReceiptChain } from "./otEwsChangeReceipt.js";
export type { EwsOpenReceipt, EwsApproveReceipt } from "./otEwsChangeReceipt.js";

// PCM-OT-III: Control Network Topology Anchor (CNTA) — OT/ICS Bridge
export { TopologyAnchor } from "./otTopologyAnchor.js";
export type { OtDevice, TopologySeal } from "./otTopologyAnchor.js";

// PCM-OT-IV: Safety Instrumented System Receipt (SISR) — OT/ICS Bridge
export { SisReceiptChain } from "./otSisReceipt.js";
export type { SisEvent, SisReceipt, SisEventType } from "./otSisReceipt.js";

// PCM-LXV: PQC-Signed Compliance Bundle (PQCB, GP-#85) — browser-safe ML-DSA-65 helper
export {
  generatePqcbSigningKeypair,
  signPqcbBundle,
  verifyPqcbBundle,
  sha256Hex as pqcbSha256Hex,
} from "./pqcBundleSigner.js";
export type { PqcbBundle, PqcbSignResult } from "./pqcBundleSigner.js";

// PCM-LXVIII: RTOS PQC KEM Round-Trip (RPKER, GP-#88) — browser-safe ML-KEM-768 helper
export { runMlKem768RoundTrip } from "./rtosPqcKemRound.js";
export type { RpkerRoundResult } from "./rtosPqcKemRound.js";

// ── Sprint 8: rtosPCM FAM-S Codec Core (PCM-LXIX–LXXII) ─────────────────────
// Browser-safe. Hardware-rooted in PCM MLC cell-state physics.
export {
  encodeState,
  decodeState,
  verifyInjectivity,
  wesEntropyBound,
  wesGate,
  rwaGate,
  fcpVerify,
  MLC_ALPHABET,
} from "./cellStateEncoder.js";
export type { MlcState, WesCell, RwaWriteContext, RwaVerdict, FcpResult } from "./cellStateEncoder.js";

// ── Sprint 8: rtosPCM FAM-T CRTA Chains (PCM-LXXIII–LXXVI) ──────────────────
// Browser-safe WebCrypto HMAC chain primitives for PCM state transitions.
export {
  buildStcReceipt,
  buildWecReceipt,
  buildMcrReceipt,
  buildRdaReceipt,
  WEAR_EPOCH_CRTA_GENESIS,
} from "./wearEpochCrta.js";
export type {
  StcInput,
  StcReceipt as StcReceiptPrimitive,
  WecInput,
  WecReceipt as WecReceiptPrimitive,
  McrInput,
  McrReceipt as McrReceiptPrimitive,
  McrVerdict,
  RdaInput,
  RdaReceipt as RdaReceiptPrimitive,
} from "./wearEpochCrta.js";

// ── Sprint 9: rtosPCM FAM-U VeriGate (PCM-LXXVII–LXXX) ──────────────────────
// Browser-safe WebCrypto. Hardware anchor + freshness + integrity + bridge.
export {
  buildRhaResult,
  buildRfgResult,
  buildRisResult,
  buildRcpResult,
  RTOSPCM_GENESIS,
} from "./rtosPcm.js";
export type {
  RhaInput,
  RhaResult,
  RfgInput,
  RfgResult,
  RisInput,
  RisResult,
  RcpInput,
  RcpResult,
} from "./rtosPcm.js";

// ── Sprint 10: rtosPCM FAM-V Production Bridge + FAM-W Lifecycle & Compliance ──
// Browser-safe WebCrypto. Firmware attestation, array consensus, scrub-cycle,
// cold-boot continuity, cell retirement, dual-time anchor, firmware migration,
// and the compliance audit bundle that closes the full composition.
export {
  buildHarResult,
  buildAcrResult,
  buildScrResult,
  buildCbrResult,
  buildCrrResult,
  buildDtaResult,
  buildFumResult,
  buildCabResult,
  RTOSPCM_FAMVW_GENESIS,
} from "./rtosPcmFamVW.js";
export type {
  HarInput,
  HarResult,
  AcrInput,
  AcrResult,
  ScrInput,
  ScrResult,
  CbrInput,
  CbrResult,
  CrrInput,
  CrrResult,
  RetirementReason,
  DtaInput,
  DtaResult,
  FumInput,
  FumResult,
  CabInput,
  CabResult,
  CabChainHeads,
} from "./rtosPcmFamVW.js";

// ── Sprint 11: rtosPCM FAM-X Power-Adaptive Encoding + FAM-Y Production SDK Integrity ──
// Browser-safe WebCrypto. Power budget receipts, wear-cost encoding, thermal
// headroom, efficiency cascade (FAM-X) and SDK package anchor, version matrix,
// update channel binding, self-verification receipt (FAM-Y).
export {
  buildPbrResult,
  buildWcrResult,
  buildThrResult,
  buildEcrResult,
  buildSpaResult,
  buildVmrResult,
  buildUcbResult,
  buildSvrResult,
  RTOSPCM_FAMXY_GENESIS,
} from "./rtosPcmFamXY.js";
export type {
  PbrTier,
  PbrInput,
  PbrResult,
  WcrInput,
  WcrResult,
  ThrLevel,
  ThrInput,
  ThrResult,
  EcrInput,
  EcrResult,
  SpaInput,
  SpaResult,
  VmrInput,
  VmrResult,
  UcbInput,
  UcbResult,
  SvrInput,
  SvrResult,
} from "./rtosPcmFamXY.js";

// ── FAM-Z: Boot Posture Attestation (Sprint 12) ─────────────────────────────
export {
  buildBparResult,
  RTOSPCM_FAMZ_GENESIS,
  CNSA_2_0_ALLOWLIST,
} from "./rtosPcmFamZ.js";
export type { BparInput, BparResult } from "./rtosPcmFamZ.js";

// ── Sprint 13: QS PCM FAM-AA — Regulatory Calculation Receipt (PCM-XCVIII) ──
export {
  buildRcrResult,
  verifyRcrTag,
  hashCalcPayload,
  GENESIS_RCR_TAG,
} from "./qsPcmFamAA.js";
export type { RcrInput, RcrResult } from "./qsPcmFamAA.js";

// ── Sprint 14: QS PCM FAM-AB — Site Photo + Video Evidence Receipts (PCM-XCIX/C) ──
export {
  buildSperResult,
  buildSsvrResult,
  computeFramesMerkleRoot,
  GENESIS_SPER_TAG,
  GENESIS_SSVR_TAG,
} from "./qsPcmFamAB.js";
export type { SperInput, SperResult, SsvrInput, SsvrResult } from "./qsPcmFamAB.js";

// ── Sprint 16: Legal Engine PCM FAM-AD — Legal Compliance Chain Receipts (PCM-CIII/CIV/CV) ──
export {
  buildLecrResult,
  buildRcfrResult,
  buildAqirResult,
  hashCorpus,
  GENESIS_LECR_TAG,
  GENESIS_RCFR_TAG,
  GENESIS_AQIR_TAG,
} from "./legalPcmFamAD.js";
export type { LecrInput, LecrResult, RcfrInput, RcfrResult, AqirInput, AqirResult } from "./legalPcmFamAD.js";

// ── Sprint 15: Talent Scout PCM FAM-AC — Recruiting Chain Receipts (PCM-CI/CII) ──
export {
  buildRccrResult,
  buildSirResult,
  hashEventPayload,
  hashSequenceConfig,
  GENESIS_RCCR_TAG,
  GENESIS_SIR_TAG,
} from "./talentPcmFamAC.js";
export type { RccrInput, RccrResult, SirInput, SirResult, RccrEventType } from "./talentPcmFamAC.js";
