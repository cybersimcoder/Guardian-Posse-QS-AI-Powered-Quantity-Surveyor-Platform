export { encodeNC2, decodeNC2, NC2_PROFILE } from "./nc2Binary.js";
/**
 * @guardian-posse/nucleus-sdk
 *
 * VPS field SDK — encoder / decoder nodes with Nucleus heartbeat.
 *
 * Quick start:
 *   import { createSession, encodeBuffer, decodePayload } from "@guardian-posse/nucleus-sdk";
 *
 *   const session = createSession();
 *   const result  = encodeBuffer(session, Buffer.from("sensor telemetry data"));
 *   // result.payload → forward to decoder VPS
 *   // result.crtaChainHead → send to Nucleus
 */

export {
  createSession,
  encodeBuffer,
  decodePayload,
  encodeBlock,
  randomKeyHex,
  hmacHex,
  sha256hex,
  CODEBOOK_SIZE,
  BLOCK_BYTES,
  CODEBOOK_ID,
  type CodecSession,
  type CodecBlock,
  type CodebookEntry,
  type EncodeResult,
  type DecodeResult,
  type EncodedPayload,
} from "./codec.js";

export {
  buildLut,
  packNibbles,
  unpackNibbles,
  buildHuffman,
  huffmanEncode,
  huffmanDecode,
  encodeFast,
  decodeFast,
  estimateEntropy,
  encodeFull,
  decodeFull,
  ENTROPY_THRESHOLD,
  ENTROPY_SAMPLE_SIZE,
  FULL_DEFAULT_MAX_OUTPUT_BYTES,
  type HuffmanTree,
  type FastEncodeResult,
  type FullEncodeResult,
  type FullStats,
} from "./fastCodec.js";

export { verifyFullCodecPrecision, type FullCodecPrecisionEvidence } from "./precisionEvidence.js";

export {
  NucleusClient,
  canonicalFieldEvent,
  type NucleusClientConfig,
  type HeartbeatPayload,
  type ReceiptPayload,
} from "./nucleusClient.js";

export {
  initializeCredentialBundle,
  createCredentialMaterial,
  writeInitialCredentialFiles,
  loadPrivateKeyFile,
  readSequenceState,
  createFileSequenceStateStore,
  writeOwnerOnlyAtomic,
  assertOwnerOnlyFile,
  type CredentialBundle,
  type NucleusSequenceState,
  type CredentialMaterial,
} from "./credentials.js";

export {
  createPrivateKeyStorage,
  validateEd25519PrivateKey,
  NUCLEUS_KEY_SERVICE,
  type PrivateKeyStorage,
  type PrivateKeyStorageKind,
  type PrivateKeyStorageOptions,
  type ProcessResult,
  type ProcessRunner,
  type ResolvedPrivateKeyStorageKind,
} from "./privateKeyStorage.js";

export {
  EncryptedOfflineEventQueue,
  FileOfflineEventQueueStore,
  OfflineEventQueueError,
  OfflineEventQueueIntegrityError,
  OfflineEventQueueCapacityError,
  type OfflineEvent,
  type OfflineEventStream,
  type OfflineEventQueueStore,
  type EncryptedOfflineEventQueueConfig,
} from "./offlineEventQueue.js";

export {
  createFieldServer,
  type FieldServerConfig,
} from "./server.js";

export { TelemetryMirror, mirrorDestination,
  type TelemetryMirrorConfig, type MirrorIdentity, type MirrorStatus } from "./telemetryMirror.js";

export {
  CODEBOOK_ALGORITHM,
  MAX_TRAINING_VECTORS,
  buildGcqCodebook,
  codebookArtifactDigest,
  deterministicSyntheticBytes,
  isValidCodebookEntries,
  sourceDigest,
  trainingVectorsFromBytes,
  verifyCodebookArtifactV2,
  type CodebookBuildResult,
  type CodebookTrainingMode,
  type CodebookTrainingProvenance,
  type CodebookTrainingRequest,
  type VerifiedCodebookArtifactV2,
} from "./codebookBuilder.js";
