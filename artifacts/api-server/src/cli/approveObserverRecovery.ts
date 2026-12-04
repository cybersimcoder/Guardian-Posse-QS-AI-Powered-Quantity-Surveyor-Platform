import { createInterface } from "node:readline/promises";
import { userInfo } from "node:os";
import { pool } from "@workspace/db";
import { approveObserverRecovery, parseRecoveryRequest } from "../services/spiderclawObserverRecovery.js";
import { localObservationHost } from "../routes/spiderclaw-hub-observation.js";

// Execute in the ORIGINAL installed Hub source/runtime with its database config.
// No HTTP approval endpoint, automatic installation session or reader authority.
async function main() {
  if (!localObservationHost() || !process.stdin.isTTY || process.argv.length !== 3 ||
      process.env.SPIDERCLAW_OBSERVATION_READ_TOKEN) throw Error("Interactive native Hub operator required; managed readers cannot be recovered");
  const encoded = process.argv[2];
  if (!/^[A-Za-z0-9_-]{1,2048}$/.test(encoded)) throw Error("Invalid request");
  const request = parseRecoveryRequest(JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")));
  if (request.hubId !== process.env.GP_LOCAL_HUB_ID) throw Error("Not this original Hub");
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    process.stdout.write(`Read-only reader recovery\nHub: ${request.hubId}\nOriginal API: ${request.api}\nRetained reader SHA-256: ${request.oldHash}\nReplacement SHA-256: ${request.newHash}\n` +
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
