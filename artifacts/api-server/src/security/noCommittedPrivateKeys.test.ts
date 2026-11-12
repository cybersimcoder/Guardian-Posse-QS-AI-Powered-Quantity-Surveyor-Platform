// ─── Secret guard: no private-key PEM blocks in version control ──────────────
//
// A private signing key (the verifier-hashes ed25519 key) was once committed into
// the git-tracked `.replit` under [userenv.development]. That defeats the whole
// trust boundary: anyone with repo access could forge a "valid" signature. The
// private half must live ONLY in secret storage (dev/build env secret), never in
// a tracked file — see artifacts/api-server/docs/verifier-key-rotation.md.
//
// This suite is the loud backstop. It scans every git-tracked text file for a
// PEM PRIVATE KEY header and fails if one is found, so a re-introduction is
// caught by `test:ci` before it can merge.

import { describe, it, expect } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(here, "../../../..");

// Build the marker without writing a literal contiguous PEM header in this file,
// so this guard never matches its own source.
const PEM_PRIVATE_KEY_RE = new RegExp(
  ["-----BEGIN ", "[A-Z0-9 ]*", "PRIVATE KEY", "-----"].join(""),
);

function findTrackedPrivateKeyFiles(root: string): string[] {
  // Git scans tracked working-tree text directly, without materializing every
  // file through thousands of JS stat/read calls. Disable textconv, bound Git's
  // worker count and return filenames only, never matching key material.
  // Unlike the old 512 KiB limit, large tracked text is still inspected.
  const result = spawnSync("git", [
    "-c", "grep.threads=2", "grep", "--no-textconv", "-I", "-l", "-z",
    "-E", "-e", PEM_PRIVATE_KEY_RE.source, "--", ".",
  ], {
    cwd: root,
    encoding: "utf8",
    timeout: 45000,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error || (result.status !== 0 && result.status !== 1)) {
    throw new Error("Tracked private-key scan did not complete; no clean result established.");
  }
  return result.stdout.split("\0").filter(Boolean).sort();
}

describe("no private-key PEM blocks are committed to version control", () => {
  it(".replit holds no PRIVATE KEY block (secrets belong in secret storage)", () => {
    const replit = readFileSync(resolve(REPO_ROOT, ".replit"), "utf8");
    expect(
      PEM_PRIVATE_KEY_RE.test(replit),
      "A PRIVATE KEY block is present in .replit. Remove it and store the key as a secret " +
        "(see artifacts/api-server/docs/verifier-key-rotation.md).",
    ).toBe(false);
  });

  it("no git-tracked text file contains a PRIVATE KEY PEM header", () => {
    const offenders = findTrackedPrivateKeyFiles(REPO_ROOT);
    expect(
      offenders,
      `Private-key PEM block found in committed file(s): ${offenders.join(", ")}. ` +
        "Private keys must live only in secret storage, never in version control.",
    ).toEqual([]);
  }, 60000);

  it("detects tracked synthetic markers including large text, but not untracked or binary files", () => {
    const root = mkdtempSync(resolve(tmpdir(), "gp-private-key-scan-fixture-"));
    try {
      execFileSync("git", ["-c", "core.hooksPath=/dev/null", "init", "-q", root]);
      const marker = ["-----BEGIN ", "PRIVATE KEY", "-----"].join("");
      writeFileSync(resolve(root, "tracked.txt"), marker + "\nSYNTHETIC_NONSECRET_MARKER\n");
      writeFileSync(resolve(root, "large.txt"), "x".repeat(600_000) + "\n" + marker + "\n");
      writeFileSync(resolve(root, "binary.dat"), Buffer.from("\0" + marker));
      writeFileSync(resolve(root, "untracked.txt"), marker);
      execFileSync("git", [
        "-c", "core.hooksPath=/dev/null", "add", "--", "tracked.txt", "large.txt", "binary.dat",
      ], { cwd: root });
      expect(findTrackedPrivateKeyFiles(root)).toEqual(["large.txt", "tracked.txt"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("does not treat an unavailable repository as a clean scan", () => {
    const root = mkdtempSync(resolve(tmpdir(), "gp-private-key-scan-unavailable-"));
    try {
      expect(() => findTrackedPrivateKeyFiles(root)).toThrow("no clean result established");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
