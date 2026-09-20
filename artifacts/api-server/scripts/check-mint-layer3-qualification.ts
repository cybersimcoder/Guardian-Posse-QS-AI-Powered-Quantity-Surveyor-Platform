import { readFile } from "node:fs/promises";
import { evaluateMintLayer3Qualification, type MintLayer3Evidence } from "../src/services/mintLayer3Support.js";

const path = process.argv[2];
let evidence: Record<string, MintLayer3Evidence[]> = {};
if (path) {
  evidence = JSON.parse(await readFile(path, "utf8")) as Record<string, MintLayer3Evidence[]>;
}
const result = evaluateMintLayer3Qualification(evidence);
process.stdout.write(`${result.status}\n`);
if (result.status !== "QUALIFIED") {
  process.stderr.write(`${result.reason}\nMissing: ${result.missingGateIds.join(", ") || "none"}\nInvalid: ${result.invalidGateIds.join(", ") || "none"}\nExpired: ${result.expiredGateIds.join(", ") || "none"}\n`);
  process.exitCode = 1;
}