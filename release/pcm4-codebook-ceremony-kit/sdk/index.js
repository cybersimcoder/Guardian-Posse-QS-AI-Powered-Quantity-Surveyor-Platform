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
export { createSession, encodeBuffer, decodePayload, encodeBlock, randomKeyHex, hmacHex, sha256hex, CODEBOOK_SIZE, BLOCK_BYTES, CODEBOOK_ID, } from "./codec.js";
export { buildLut, packNibbles, unpackNibbles, buildHuffman, huffmanEncode, huffmanDecode, encodeFast, decodeFast, estimateEntropy, encodeFull, decodeFull, ENTROPY_THRESHOLD, ENTROPY_SAMPLE_SIZE, } from "./fastCodec.js";
export { NucleusClient, canonicalFieldEvent, } from "./nucleusClient.js";
export { initializeCredentialBundle, createCredentialMaterial, writeInitialCredentialFiles, loadPrivateKeyFile, readSequenceState, createFileSequenceStateStore, writeOwnerOnlyAtomic, assertOwnerOnlyFile, } from "./credentials.js";
export { createPrivateKeyStorage, validateEd25519PrivateKey, NUCLEUS_KEY_SERVICE, } from "./privateKeyStorage.js";
export { EncryptedOfflineEventQueue, FileOfflineEventQueueStore, OfflineEventQueueError, OfflineEventQueueIntegrityError, OfflineEventQueueCapacityError, } from "./offlineEventQueue.js";
export { createFieldServer, } from "./server.js";
export { CODEBOOK_ALGORITHM, MAX_TRAINING_VECTORS, buildGcqCodebook, codebookArtifactDigest, deterministicSyntheticBytes, isValidCodebookEntries, sourceDigest, trainingVectorsFromBytes, verifyCodebookArtifactV2, } from "./codebookBuilder.js";
//# sourceMappingURL=index.js.map