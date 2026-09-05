/**
 * Detached signing helper. Run on an operator-controlled machine:
 *   tsx scripts/guardian-fabric-sign.ts envelope.json /secure/key.pem
 * It reads no environment signing material and never prints private-key bytes.
 */
import { readFile, writeFile } from "node:fs/promises";
import { sign } from "node:crypto";
import { envelopePreimage, sha256, validateEnvelope } from "../src/services/guardianConnectionFabric.js";

const [inputPath, keyPath, outputPath = "guardian-envelope.signed.json"] = process.argv.slice(2);
if (!inputPath || !keyPath) throw new Error("usage: guardian-fabric-sign <envelope.json> <explicit-private-key-path> [output.json]");
const candidate = JSON.parse(await readFile(inputPath, "utf8"));
// A signing candidate may have an empty signature, but all other protocol
// invariants must hold before bytes are generated.
candidate.signature = candidate.signature || "0".repeat(32);
const envelope = validateEnvelope(candidate);
const preimage = envelopePreimage(envelope);
const privateKey = await readFile(keyPath);
const signature = sign(null, Buffer.from(preimage), privateKey).toString("base64url");
await writeFile(outputPath, `${JSON.stringify({ ...envelope, signature }, null, 2)}\n`, { mode: 0o600 });
process.stdout.write(`${JSON.stringify({ canonicalSha256: sha256(preimage), outputPath })}\n`);