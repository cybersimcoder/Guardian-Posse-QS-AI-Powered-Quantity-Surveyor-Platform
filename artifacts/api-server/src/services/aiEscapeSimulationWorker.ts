import { runAiEscapeSimulationLocal } from "./aiEscapeSimulation.js";

function finish(message: { ok: true; report: unknown } | { ok: false; error: string }): void {
  if (typeof process.send !== "function") {
    process.exitCode = 1;
    return;
  }
  process.send(message, () => {
    if (typeof process.disconnect === "function") process.disconnect();
  });
}

async function main(): Promise<void> {
  const runId = process.argv[2];
  if (typeof runId !== "string" || !/^[A-Za-z0-9._:-]{1,120}$/.test(runId)) {
    throw new Error("Invalid run ID supplied to isolated simulation worker.");
  }
  const report = await runAiEscapeSimulationLocal(runId);
  finish({ ok: true, report });
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  finish({ ok: false, error: message.slice(0, 1000) });
});