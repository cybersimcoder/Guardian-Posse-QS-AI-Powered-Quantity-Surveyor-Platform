import { createInterface } from "node:readline/promises";
import { userInfo } from "node:os";
import { pool } from "@workspace/db";
import { approveObserverRecovery, inspectInitialObserverIssuance, parseRecoveryRequest } from "../services/spiderclawObserverRecovery.js";
import { localObservationHost } from "../routes/spiderclaw-hub-observation.js";

// Execute in the ORIGINAL installed Hub source/runtime with its database config.
// No HTTP approval endpoint, automatic installation session or reader authority.
async function main() {
  if (!localObservationHost() || !process.stdin.isTTY ||
      process.env.SPIDERCLAW_OBSERVATION_READ_TOKEN) throw Error("Interactive native Hub operator required; managed readers cannot be recovered");
  if (process.argv.length === 4 && process.argv[2] === "--inspect-initial") {
    const record = await inspectInitialObserverIssuance(process.env.GP_LOCAL_HUB_ID ?? "", process.argv[3]);
    process.stdout.write("Exact initial issuance retained on this Hub (not proof of desktop delivery or loss).\n" +
      "Verify this is the original Hub and independently confirm replacement with its operator.\n" +
      "Paste this public record into the desktop's lost-first-response field:\n" +
      JSON.stringify(record) + "\n");
    return;
  }
  if (process.argv.length !== 3) throw Error("Exact request required");
  const encoded = process.argv[2];
  if (!/^[A-Za-z0-9_-]{1,2048}$/.test(encoded)) throw Error("Invalid request");
  const request = parseRecoveryRequest(JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")));
  if (request.hubId !== process.env.GP_LOCAL_HUB_ID) throw Error("Not this original Hub");
  if (request.issuanceId) {
    const original = await inspectInitialObserverIssuance(request.hubId, request.api);
    if (original.issuanceId !== request.issuanceId || original.oldHash !== request.oldHash) {
      throw Error("Not this retained initial issuance");
    }
  }
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    process.stdout.write(`Read-only reader recovery\nHub: ${request.hubId}\nOriginal API: ${request.api}\nRetained reader SHA-256: ${request.oldHash}\nReplacement SHA-256: ${request.newHash}\n` +
      (request.issuanceId ? `Initial issuance: ${request.issuanceId}\nDesktop has NO retained old reader. Confirm lost delivery independently; this may be a different desktop account.\n` : "") +
      "Compare these against the original installed Hub and desktop records, not discovery or a newly selected server.\n" +
      "Approval replaces only this matching reader, preserves its old database record, and grants no command authority.\n");
    const expected = `approve ${request.hubId} ${request.api}`;
    if (await prompt.question(`Only if this is the ORIGINAL Hub, type '${expected}': `) !== expected) throw Error("Denied; nothing changed");
    await approveObserverRecovery(request, `os:${userInfo().uid}:${userInfo().username}`);
    process.stdout.write("Approved for ten minutes. Return to the same desktop account and finish recovery.\n");
  } finally { prompt.close(); }
}
main().catch(() => { process.stderr.write("Recovery approval refused or unavailable; no reader replacement was authorized.\n"); process.exitCode = 1; })
  .finally(() => pool.end());
