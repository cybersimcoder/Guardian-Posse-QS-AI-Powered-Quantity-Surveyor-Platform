/**
 * Nucleus Field Server — Express HTTP API
 *
 * Encoder mode  (NUCLEUS_MODE=encoder)
 *   POST /encode        — encode data, return compressed payload + CRTA receipt
 *   GET  /session       — current session stats
 *
 * Decoder mode  (NUCLEUS_MODE=decoder)
 *   POST /decode        — decode + verify CRTA chain, return data + verify receipt
 *   GET  /session       — current session stats
 *
 * Both modes:
 *   GET  /health        — liveness probe
 *   GET  /status        — full node status (mode, stats, last heartbeat)
 *   POST /session/reset — start a new codec session
 */
import { type Application } from "express";
import { type CodebookEntry } from "./codec.js";
import { type CodebookTrainingProvenance } from "./codebookBuilder.js";
import { NucleusClient, type NucleusClientConfig } from "./nucleusClient.js";
export interface FieldServerConfig {
    mode: "encoder" | "decoder";
    port: number;
    nodeId: string;
    nodeLabel: string;
    sessionKeyHex?: string;
    initialCodebook?: CodebookEntry[];
    codebookMetadata?: CodebookTrainingProvenance & {
        artifactDigest: string;
    };
    approvedCodebookArtifactDigest?: string;
    apiToken?: string;
    nucleus: NucleusClientConfig;
    decoderEndpointUrl?: string;
}
export declare function createFieldServer(cfg: FieldServerConfig): {
    app: Application;
    client: NucleusClient;
};
//# sourceMappingURL=server.d.ts.map