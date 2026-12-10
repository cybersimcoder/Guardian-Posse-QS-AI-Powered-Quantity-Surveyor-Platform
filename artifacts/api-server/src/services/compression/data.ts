import { gzipSync } from "node:zlib";
import { nc2DecodeBytesStrict, nc2Encode } from "../../lib/embeddedCodec.js";
import { MAX_INPUT, hash, Rejected, type Execution } from "./policy.js";
import { NC2F_DECODER } from "./portable-decoder.js";

const magic = Buffer.from("NC2F\x01", "binary");
const headerBytes = magic.length + 1 + 4 + 32;

export function restoreNc2File(file: Buffer): Buffer {
  if (file.length <= headerBytes || file.length > MAX_INPUT + headerBytes || !file.subarray(0, magic.length).equals(magic)) {
    throw new Rejected("Invalid NC2 file header or size.");
  }
  const strategy = file[5];
  const size = file.readUInt32BE(6);
  if (size < 1 || size > MAX_INPUT || (strategy !== 0 && strategy !== 1)) throw new Rejected("Invalid NC2 file manifest.");
  const encoded = file.subarray(headerBytes);
  const decoded = strategy === 0 ? encoded : nc2DecodeBytesStrict(encoded.toString("base64"), { maxOutputBytes: size });
  if (decoded.length !== size || hash(decoded) !== file.toString("hex", 10, headerBytes)) throw new Rejected("NC2 restoration checksum mismatch.");
  return decoded;
}

export async function executeData(input: Buffer, phase: (phase: string) => Promise<void>): Promise<Execution> {
  await phase("encoding");
  const start = performance.now();
  const { compressed, strategy } = nc2Encode(input, { observe: false });
  const header = Buffer.alloc(headerBytes);
  magic.copy(header);
  header[5] = strategy === "packed" ? 1 : 0;
  header.writeUInt32BE(input.length, 6);
  Buffer.from(hash(input), "hex").copy(header, 10);
  const output = Buffer.concat([header, Buffer.from(compressed, "base64")]);
  const encodeMs = performance.now() - start;
  await phase("verifying");
  const verifyStart = performance.now();
  const restored = restoreNc2File(output);
  if (!restored.equals(input)) throw new Rejected("Byte-for-byte restoration failed.");
  const restoredSha256 = hash(restored);
  const verifyMs = performance.now() - verifyStart;
  await phase("benchmarking");
  const baselineStart = performance.now();
  const bytes = gzipSync(input, { level: 6 }).length;
  return { encoder: "Nucleus NC2-LZ77 v2 / NC2F v1", scope: "All original file bytes (not file-system attributes)",
    output, restoredSha256, decoderOverheadBytes: NC2F_DECODER.length, encodeMs, verifyMs,
    nucleus: `NC2 encode and strict decode; ${strategy}`, codebook: null, pcmVerdict: "verified_exact_original_bytes",
    details: { strategy, framingBytesIncludedInOutput: headerBytes, decoderSha256: hash(NC2F_DECODER),
      decoder: "Use Download restored or run node nc2f-v1-decode.cjs INPUT.nc2 NEW_OUTPUT (Node 20+). The standalone decoder is counted once per delivery. No codebook is required." },
    baseline: { encoder: `gzip level 6 / zlib ${process.versions.zlib}`, bytes, encodeMs: performance.now() - baselineStart } };
}
