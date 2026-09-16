/**
 * Standalone edge runner. Demonstrates that the edge tier deploys and runs by
 * itself with zero backend dependency.
 *
 * Usage:
 *   tsx src/cli.ts                       # verify one of each synthetic scenario
 *   tsx src/cli.ts clean|drifted|corrupted|injected
 *   cat envelope.json | tsx src/cli.ts -  # verify an envelope from stdin
 */
import { PayloadEnvelopeSchema } from "@workspace/verigate-contract";
import { verifyPayload } from "./verifier.js";
import { makeTrack, SCENARIOS, type ScenarioKind } from "./synthetic.js";

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

function printReceipt(label: string, env: ReturnType<typeof makeTrack>, json = false) {
  const { receipt } = verifyPayload(env);
  if (json) {
    console.log(JSON.stringify(receipt));
    return;
  }
  const failed = receipt.checksRun.filter((c) => !c.passed);
  console.log(`\n── ${label} ─────────────────────────────`);
  console.log(`verdict      : ${receipt.verdict.toUpperCase()}`);
  console.log(`confidence   : ${receipt.confidence}`);
  console.log(`latency      : ${receipt.latencyMicros} µs`);
  console.log(`inputHash    : ${receipt.inputHash.slice(0, 24)}…`);
  console.log(`digest       : ${receipt.digest.slice(0, 24)}…`);
  if (failed.length) {
    for (const c of failed) {
      console.log(`  [${c.severity}] ${c.checkId}: ${c.detail ?? ""}`);
    }
  } else {
    console.log("  all checks passed");
  }
}

async function main() {
  const json = process.argv[2] === "--json";
  const arg = process.argv[json ? 3 : 2];

  if (arg === "-") {
    const parsed = PayloadEnvelopeSchema.safeParse(JSON.parse(await readStdin()));
    if (!parsed.success) {
      console.error("invalid envelope:", parsed.error.issues);
      process.exit(1);
    }
    printReceipt("stdin", parsed.data as ReturnType<typeof makeTrack>, json);
    return;
  }

  const kinds: ScenarioKind[] =
    arg && SCENARIOS.includes(arg as ScenarioKind)
      ? [arg as ScenarioKind]
      : SCENARIOS;

  for (const kind of kinds) printReceipt(kind, makeTrack(kind), json);
}

main();
