// ─── Drift guard: kojie-hub.ts allowed list ↔ handler chain ──────────────────
//
// WHAT THIS PROVES
// ────────────────
// The allowed[] array near line 132 of kojie-hub.ts is the gate that rejects
// unknown targets with a 400.  The else-if handler chain below it generates
// the actual script for each target.  These two lists must stay in perfect
// sync — if a developer adds a new `else if (target === "new-target")` handler
// but forgets to add "new-target" to allowed[], real requests will always hit
// the 400 branch and the handler will never run.  The inverse (allowed entry
// with no handler) produces a silent 200 with an empty/fallthrough response.
//
// This test catches both failure modes by parsing the source at test time,
// with no network calls and no database.
//
// SPECIAL CASE — "pi2"
// ─────────────────────
// "pi2" is handled via the else-branch that follows `if (target === "pi1")`.
// There is no explicit `target === "pi2"` string in the handler chain.
// The test knows about this and treats "pi2" as implicitly handled.
//
// PENTEST TARGET CONSISTENCY
// ──────────────────────────
// Around line 238 of kojie-hub.ts the handler selects PENTEST_API_KEY vs
// KOJIE_API_KEY by checking a second hardcoded list:
//
//   const isPentestTarget = ["pentest-pi", ...].includes(target);
//
// If a developer adds a new pentest target to allowed[] and its handler but
// forgets to add it to the isPentestTarget array, the target silently runs
// with KOJIE_API_KEY instead of PENTEST_API_KEY at field time — a
// security-adjacent misconfiguration that produces no error.
//
// The "isPentestTarget array ⊆ allowed[]" test below catches the inverse
// failure: a target listed in isPentestTarget that was removed from allowed[]
// (an orphan pentest target that can never be reached).
//
// HOW TO EXTEND
// ─────────────
// Add a new target?  Do both:
//   1.  Add the string to the `allowed` array in kojie-hub.ts (~line 132).
//   2.  Add an `else if (target === "new-target")` branch to the handler chain.
// If the new target uses PENTEST_API_KEY, also add it to isPentestTarget[].
// This test will fail if either step is missing.

import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_FILE = path.resolve(__dirname, "kojie-hub.ts");

// ── Helpers ────────────────────────────────────────────────────────────────────

/**
 * Extract every string literal from the `const allowed = [ ... ]` block.
 * Matches both single- and double-quoted strings inside the array literal.
 */
function parseAllowedList(src: string): string[] {
  // Grab everything between "const allowed = [" and the matching "];"
  const blockMatch = src.match(/const allowed\s*=\s*\[([\s\S]*?)\];/);
  if (!blockMatch) throw new Error("Could not locate `const allowed = [...]` in kojie-hub.ts");

  const block = blockMatch[1];
  const entries: string[] = [];
  const re = /["']([^"']+)["']/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    entries.push(m[1]);
  }
  return entries;
}

/**
 * Extract every string literal from the `isPentestTarget = [ ... ]` inline
 * array in the source.  The expression looks like:
 *
 *   const isPentestTarget = ["pentest-pi", ...].includes(target);
 *
 * We grab everything between the `[` that follows `isPentestTarget =` and the
 * closing `]` before `.includes`, then pull out the quoted strings.
 */
function parsePentestTargets(src: string): string[] {
  // Match: isPentestTarget = ["...", ...].includes
  const blockMatch = src.match(/isPentestTarget\s*=\s*\[([\s\S]*?)\]\.includes/);
  if (!blockMatch) throw new Error("Could not locate `isPentestTarget = [...]` in kojie-hub.ts");
  const block = blockMatch[1];
  const entries: string[] = [];
  const re = /["']([^"']+)["']/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    entries.push(m[1]);
  }
  return entries;
}

/**
 * Extract every target literal from `if (target === "...")` and
 * `else if (target === "...")` expressions in the source.
 *
 * Note: "pi2" uses an `else` branch rather than an explicit check, so it will
 * NOT appear here — the caller must account for that.
 */
function parseHandlerTargets(src: string): string[] {
  const targets: string[] = [];
  // Match both `if` and `else if` forms; capture single- or double-quoted value
  const re = /(?:else\s+)?if\s*\(\s*target\s*===\s*["']([^"']+)["']\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    targets.push(m[1]);
  }
  return targets;
}

// ── Test suite ─────────────────────────────────────────────────────────────────

describe("kojie-hub.ts — allowed list ↔ handler chain drift guard", () => {
  const src = fs.readFileSync(SOURCE_FILE, "utf8");

  const allowedList = parseAllowedList(src);
  const handlerTargets = parseHandlerTargets(src);

  // "pi2" is the implicit else-branch after the pi1 handler; it has no
  // explicit `target === "pi2"` string.  We inject it so the symmetry
  // checks below can treat it like any other handled target.
  const PI2_IMPLICIT = "pi2";
  const allHandled = new Set([...handlerTargets, PI2_IMPLICIT]);
  const allAllowed = new Set(allowedList);

  it("parses a non-empty allowed list from the source file", () => {
    expect(allowedList.length).toBeGreaterThan(0);
  });

  it("parses a non-empty handler chain from the source file", () => {
    // handlerTargets excludes pi2 (else-branch), so must have at least
    // (allowedList.length - 1) entries
    expect(handlerTargets.length).toBeGreaterThan(0);
  });

  it("every handler target is present in the allowed list", () => {
    const missing = handlerTargets.filter((t) => !allAllowed.has(t));
    expect(missing, [
      "These targets have a handler branch but are NOT in the allowed[] array.",
      "Add them to allowed[] in kojie-hub.ts, or remove the orphaned handler.",
      `Missing: ${missing.join(", ")}`,
    ].join("\n")).toEqual([]);
  });

  it("every allowed target has a handler (or is the implicit pi2 else-branch)", () => {
    const unhandled = allowedList.filter((t) => !allHandled.has(t));
    expect(unhandled, [
      "These targets are in the allowed[] array but have no matching handler branch.",
      `Add an 'else if (target === \"...\")' branch for each, or remove from allowed[].`,
      `Unhandled: ${unhandled.join(", ")}`,
    ].join("\n")).toEqual([]);
  });

  it("allowed list has no duplicates", () => {
    const seen = new Set<string>();
    const dupes: string[] = [];
    for (const t of allowedList) {
      if (seen.has(t)) dupes.push(t);
      seen.add(t);
    }
    expect(dupes, `Duplicate entries in allowed[]: ${dupes.join(", ")}`).toEqual([]);
  });

  it("handler chain has no duplicate target checks", () => {
    const seen = new Set<string>();
    const dupes: string[] = [];
    for (const t of handlerTargets) {
      if (seen.has(t)) dupes.push(t);
      seen.add(t);
    }
    expect(dupes, `Duplicate target checks in handler chain: ${dupes.join(", ")}`).toEqual([]);
  });

  // ── isPentestTarget consistency ─────────────────────────────────────────────
  // The isPentestTarget inline array selects PENTEST_API_KEY vs KOJIE_API_KEY.
  // Every string in that array must also appear in allowed[], otherwise it is an
  // orphan that can never be reached through the normal gate and the API-key
  // selection logic silently becomes dead code.

  it("parses a non-empty isPentestTarget array from the source file", () => {
    const pentestTargets = parsePentestTargets(src);
    expect(pentestTargets.length).toBeGreaterThan(0);
  });

  it("every isPentestTarget entry is present in the allowed list (no orphan pentest targets)", () => {
    const pentestTargets = parsePentestTargets(src);
    const orphans = pentestTargets.filter((t) => !allAllowed.has(t));
    expect(orphans, [
      "These targets appear in isPentestTarget[] but are NOT in the allowed[] gate.",
      "A request for them will always be rejected with 400 before isPentestTarget is evaluated.",
      "Either add them to allowed[] or remove them from isPentestTarget[].",
      `Orphans: ${orphans.join(", ")}`,
    ].join("\n")).toEqual([]);
  });

  it("isPentestTarget array has no duplicates", () => {
    const pentestTargets = parsePentestTargets(src);
    const seen = new Set<string>();
    const dupes: string[] = [];
    for (const t of pentestTargets) {
      if (seen.has(t)) dupes.push(t);
      seen.add(t);
    }
    expect(dupes, `Duplicate entries in isPentestTarget[]: ${dupes.join(", ")}`).toEqual([]);
  });
});
