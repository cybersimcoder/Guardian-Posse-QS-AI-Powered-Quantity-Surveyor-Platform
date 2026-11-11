import { createHash } from "node:crypto";
import { decodeNC2, NC2_PROFILE } from "@guardian-posse/nucleus-sdk";

type RecordValue = Record<string, unknown>;
const object = (value: unknown): value is RecordValue => value !== null && typeof value === "object" && !Array.isArray(value);
const digest = (value: Buffer) => createHash("sha256").update(value).digest("hex");

/** Bounded untrusted parsing. Trust/owner admission still comes from the original
 * Ed25519 receipt; never replace its compressed payload before verification/storage.
 */
export function decodePiNucleusTelemetry(payload: RecordValue) {
  if (!Object.hasOwn(payload, "nucleusTelemetry")) return null;
  const wire = payload.nucleusTelemetry;
  if (!object(wire) || payload.role !== "sovereign" || wire.schema !== "gp.pi1.telemetry.nc2.v1" ||
      wire.profile !== NC2_PROFILE || wire.encoder !== "source-node" ||
      !Number.isSafeInteger(wire.originalBytes) || (wire.originalBytes as number) < 1 ||
      (wire.originalBytes as number) > 262144 ||
      typeof wire.packed !== "string" || wire.packed.length > 349528 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(wire.packed) ||
      !/^[a-f0-9]{64}$/.test(String(wire.originalSha256)) ||
      !/^[a-f0-9]{64}$/.test(String(wire.encodedSha256)))
    throw Error("invalid_pi1_nc2_telemetry");
  const packed = Buffer.from(wire.packed, "base64");
  if (digest(packed) !== wire.encodedSha256) throw Error("pi1_nc2_payload_digest_mismatch");
  const restored = decodeNC2(packed, String(wire.strategy), wire.originalBytes as number);
  if (digest(restored) !== wire.originalSha256) throw Error("pi1_nc2_restoration_digest_mismatch");
  const decoded: unknown = JSON.parse(restored.toString("utf8"));
  if (!object(decoded) || decoded.role !== "sovereign" || decoded.role !== payload.role ||
      decoded.label !== payload.label || decoded.health !== payload.health ||
      Object.hasOwn(decoded, "nucleusTelemetry") || Object.hasOwn(decoded, "calculatorMeasurements"))
    throw Error("pi1_nc2_source_binding_mismatch");
  return {
    payload: { ...decoded, ...(Object.hasOwn(payload, "calculatorMeasurements")
      ? { calculatorMeasurements: payload.calculatorMeasurements } : {}) },
    observation: {
      status: "verified-lossless", profile: NC2_PROFILE, strategy: wire.strategy,
      encoder: "source-node", originalBytes: restored.length, encodedBytes: packed.length,
      // Measured JSON envelope bytes include base64/metadata, not only tokens.
      envelopeBytes: Buffer.byteLength(JSON.stringify(wire)),
      netEnvelopeSavingsPercent: (1 - Buffer.byteLength(JSON.stringify(wire)) / restored.length) * 100,
      originalSha256: wire.originalSha256, restoredSha256: digest(restored),
      decoderPlatform: process.platform, decoderArch: process.arch,
      evidenceScope: "signed-source-payload-and-lossless-restoration-not-hardware-attestation-or-governance-acceptance",
    },
  };
}
