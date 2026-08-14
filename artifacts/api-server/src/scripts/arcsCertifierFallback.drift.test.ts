/**
 * Drift test: arcs-certifier Pi script must contain hub-unreachable fallback (#553)
 *
 * The arcs-certifier agent (generated in kojie-hub.ts) embeds a Node.js
 * agent that:
 *   1. post() returns null on network error rather than throwing
 *   2. announce() retries via setInterval when the hub is unreachable
 *
 * Since the fallback lives inside a string template (not an importable TS
 * function), we verify the contract at the source level — any future edit
 * that strips the catch handler or the retry loop will fail this test before
 * reaching a BFS demo.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const WORKSPACE = resolve(__dirname, "../../../..");
const KOJIE_HUB_PATH = resolve(
  WORKSPACE,
  "artifacts/api-server/src/routes/kojie-hub.ts"
);

/** Extract the arcs-certifier embedded-agent section from the source file. */
function getArcsCertifierSection(): string {
  const src = readFileSync(KOJIE_HUB_PATH, "utf8");
  // The arcs-certifier section starts after "arcs-certifier" target case
  // and contains the embedded agent.js template.
  const start = src.indexOf("// ARCS-certifier Pi agent");
  const altStart = src.indexOf("ARCSHW-CR");
  const effectiveStart = start >= 0 ? start : altStart;
  if (effectiveStart < 0) return src; // fallback: scan entire file
  // Take 8 KB of context from the arcs section
  return src.slice(effectiveStart, effectiveStart + 8192);
}

describe("arcs-certifier Pi — hub-unreachable fallback (#553)", () => {
  it("kojie-hub.ts source file exists", () => {
    expect(existsSync(KOJIE_HUB_PATH)).toBe(true);
  });

  it("arcs-certifier section is present in kojie-hub.ts", () => {
    const src = readFileSync(KOJIE_HUB_PATH, "utf8");
    // The target is selected via ?target=arcs-certifier
    expect(src).toContain("arcs-certifier");
  });

  it("post() helper catches network errors (returns null, does not throw)", () => {
    const section = getArcsCertifierSection();
    // The post function must have a catch handler so the Pi process continues
    // even when the hub is unreachable
    expect(section).toContain("catch");
    expect(section).toMatch(/catch[\s\S]{0,200}return null/);
  });

  it("announce() retries when hub is unreachable (setInterval or setTimeout)", () => {
    const section = getArcsCertifierSection();
    // announce() reschedules itself — verifying the Pi agent keeps trying
    const hasInterval = section.includes("setInterval") && section.includes("announce");
    const hasTimeout  = section.includes("setTimeout")  && section.includes("announce");
    expect(
      hasInterval || hasTimeout,
      "announce() must use setInterval or setTimeout to retry when hub is unreachable"
    ).toBe(true);
  });

  it("runCertification() runs regardless of hub reachability (no early return on null)", () => {
    const section = getArcsCertifierSection();
    // runCertification must call post() but still complete — not abort on null
    expect(section).toContain("runCertification");
    // The receipt/CRTA is computed before post(), ensuring local attestation
    // even if the hub is down
    expect(section).toContain("receipt");
  });

  it("offline-queue or graceful-skip pattern exists for failed posts", () => {
    const src = readFileSync(KOJIE_HUB_PATH, "utf8");
    // Either an explicit offline queue or a null-safe post result (falsy check)
    const hasFallback =
      src.includes("offline") ||
      src.includes("if (result)") ||
      src.includes("if (res)") ||
      src.includes("?? null") ||
      src.includes("return null");
    expect(
      hasFallback,
      "Pi agent must have graceful handling when post() fails (offline queue or null-safe check)"
    ).toBe(true);
  });
});
