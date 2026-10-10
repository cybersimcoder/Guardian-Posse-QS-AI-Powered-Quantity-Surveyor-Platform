import { createHash } from "node:crypto";
import os from "node:os";
import type { EncodedPayload } from "./codec.js";

export function captureNativeHostTelemetry(): string {
  if (process.platform !== "darwin" || process.arch !== "arm64") {
    throw new Error("native_arm64_mac_required");
  }
  return JSON.stringify({
    schema: "nucleus-native-host-observation-v1",
    observedAt: new Date().toISOString(),
    source: "encoder-host-os-observation",
    platform: process.platform, arch: process.arch,
    uptimeSeconds: os.uptime(), loadAverage: os.loadavg(),
    totalMemoryBytes: os.totalmem(), freeMemoryBytes: os.freemem(),
  });
}

const hash = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

/** Operational byte evidence, NOT an enrolled-node signature or a VeriGate acceptance. */
export function verifyCodecRoundtrip(input: Buffer, payload: EncodedPayload, decoder: Record<string, unknown>) {
  const payloadBytes = Buffer.from(JSON.stringify(payload), "utf8");
  const hex = decoder.decodedHex;
  const validHex = typeof hex === "string" && hex.length === input.length * 2 && /^(?:[0-9a-f]{2})*$/i.test(hex);
  const restored = validHex ? Buffer.from(hex as string, "hex") : null;
  const exactBytes = restored !== null && input.equals(restored);
  const chainValid = decoder.ok === true && decoder.chainValid === true &&
    decoder.sessionId === payload.sessionId && decoder.decodedBytes === input.length &&
    decoder.chainHead === payload.blocks.at(-1)?.crtaTag &&
    decoder.verifiedBlocks === payload.blocks.length &&
    Array.isArray(decoder.failedBlocks) && decoder.failedBlocks.length === 0;
  return {
    schema: "nucleus-codec-roundtrip-observation-v1",
    verified: exactBytes && chainValid,
    inputSha256: hash(input), payloadSha256: hash(payloadBytes),
    restoredSha256: restored ? hash(restored) : null,
    exactBytes, chainValid,
    originalBytes: input.length, applicationPayloadBytes: payloadBytes.length,
    netPayloadSavingsPercent: input.length ? (1 - payloadBytes.length / input.length) * 100 : 0,
    payloadHashPreimage: "UTF-8 JSON.stringify of the returned payload; excludes the session key",
    engine: "legacy-field-gcq-with-retained-original-blocks",
    evidenceScope: "operational-observation-not-verigate-acceptance",
  };
}
