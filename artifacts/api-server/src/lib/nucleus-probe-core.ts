import { createHash } from "node:crypto";
import { z } from "zod";
import { nc2Encode, nc2DecodeStrict } from "./embeddedCodec.js";

export const NUCLEUS_PROBE_TOOL = "nucleus.nc2.roundtrip";
export const NUCLEUS_PROBE_ACTION = "verify";
const schema = z.object({ sampleId: z.literal("gp-nc2-public-probe-v1") }).strict();
const digest = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value).sort().map(key =>
    `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(",")}}`;
}
export const isNucleusProbePayload = (payload: unknown) => schema.safeParse(payload).success;
export type NucleusProbeProfile = Readonly<{
  codec: "nucleus-embedded-nc2"; version: "2"; fingerprint: string;
  externalFullModeCodebook: false;
  artifactBinding?: Readonly<{ schema: string; manifestDigest: string; bundleSha256: string; codecSourceSha256: string }>;
}>;

/** Pure public sample calculation. Profile authority belongs to its caller,
 * not to an HTTP payload or to this calculation helper. */
export function runNucleusProbeWithProfile(payload: unknown, profile: NucleusProbeProfile) {
  const input = schema.parse(payload);
  const source = "Guardian Posse public NC2 qualification probe. No customer data. Encoder-to-decoder exact-byte check.\n".repeat(64);
  const encoded = nc2Encode(source);
  const decoded = nc2DecodeStrict(encoded.compressed, { maxOutputBytes: Buffer.byteLength(source, "utf8") });
  const original = Buffer.from(source, "utf8"), restored = Buffer.from(decoded.data, "utf8");
  if (!original.equals(restored) || decoded.outputBytes !== original.length) throw Error("NC2 roundtrip exact-byte validation failed");
  const profileDigest = digest(canonical(profile));
  const binding = {
    sampleId: input.sampleId, profile, profileDigest,
    inputSha256: digest(source), encodedWireSha256: digest(encoded.compressed),
    decodedSha256: digest(decoded.data), originalBytes: original.length,
    compressedBytes: encoded.compressedBytes, encodedWireBytes: Buffer.byteLength(encoded.compressed, "utf8"),
    decodedBytes: restored.length, exactBytesRestored: true,
  };
  return {
    adapter: NUCLEUS_PROBE_TOOL, deterministicValidation: true, evidenceScope: "api-host-public-probe",
    ...binding, roundtripDigest: digest(canonical(binding)),
    limitations: ["Not a native encoder/decoder observation.", "Does not activate or qualify a Full-mode codebook.",
      "Not CUI, production-workload or hardware acceptance.", "Receipt projection is not independent signature verification."],
  };
}
