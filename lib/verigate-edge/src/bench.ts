/**
 * Latency benchmark for the edge gate. Reports per-call latency percentiles so
 * the <1 ms added-latency budget (a TARGET, not a guarantee) can be measured on
 * the host hardware. Results vary by machine and are not a fielded measurement.
 */
import { EdgeVerifier } from "./verifier.js";
import { makeTrack, SCENARIOS } from "./synthetic.js";

const ITERATIONS = Number(process.argv[2] ?? 20000);
if (!Number.isSafeInteger(ITERATIONS) || ITERATIONS < 1 || ITERATIONS > 1_000_000) {
  throw new Error("Iterations must be an integer between 1 and 1000000");
}

function percentile(sorted: number[], p: number): number {
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function main() {
  const verifier = new EdgeVerifier();
  const envelopes = Array.from({ length: 256 }, (_, i) =>
    makeTrack(SCENARIOS[i % SCENARIOS.length]),
  );

  // Warm up the JIT.
  for (let i = 0; i < 2000; i++) verifier.verify(envelopes[i % envelopes.length]);

  const samples: number[] = new Array(ITERATIONS);
  for (let i = 0; i < ITERATIONS; i++) {
    const env = envelopes[i % envelopes.length];
    const start = performance.now();
    verifier.verify(env);
    samples[i] = (performance.now() - start) * 1000; // µs
  }

  samples.sort((a, b) => a - b);
  const sum = samples.reduce((a, b) => a + b, 0);

  console.log(`verigate-edge latency benchmark (${ITERATIONS.toLocaleString()} iters)`);
  console.log(`  mean : ${(sum / ITERATIONS).toFixed(2)} µs`);
  console.log(`  p50  : ${percentile(samples, 50).toFixed(2)} µs`);
  console.log(`  p95  : ${percentile(samples, 95).toFixed(2)} µs`);
  console.log(`  p99  : ${percentile(samples, 99).toFixed(2)} µs`);
  console.log(`  max  : ${samples[samples.length - 1].toFixed(2)} µs`);
  const budgetUs = 1000;
  const within = samples.filter((s) => s < budgetUs).length;
  console.log(
    `  within <1 ms budget: ${((within / ITERATIONS) * 100).toFixed(2)}%`,
  );
}

main();
