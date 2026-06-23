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
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(here, "../../../..");

// Build the marker without writing a literal contiguous PEM header in this file,
// so this guard never matches its own source.
const PEM_PRIVATE_KEY_RE = new RegExp(
  ["-----BEGIN ", "[A-Z0-9 ]*", "PRIVATE KEY", "-----"].join(""),
);

const MAX_SCAN_BYTES = 512 * 1024; // skip large/binary blobs

function trackedFiles(): string[] {
  const out = execFileSync("git", ["ls-files", "-z"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return out.split("\0").filter(Boolean);
}

function looksBinary(buf: Buffer): boolean {
  // A NUL byte in the first chunk is a strong binary signal.
  return buf.subarray(0, 8000).includes(0);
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
    // Scans the whole tracked tree; generous timeout for a loaded CI box.
    const offenders: string[] = [];
    for (const rel of trackedFiles()) {
      const abs = resolve(REPO_ROOT, rel);
      let st;
      try {
        st = statSync(abs);
      } catch {
        continue; // file removed/renamed between ls-files and read
      }
      if (!st.isFile() || st.size > MAX_SCAN_BYTES) continue;
      const buf = readFileSync(abs);
      if (looksBinary(buf)) continue;
      if (PEM_PRIVATE_KEY_RE.test(buf.toString("utf8"))) offenders.push(rel);
    }
    expect(
      offenders,
      `Private-key PEM block found in committed file(s): ${offenders.join(", ")}. ` +
        "Private keys must live only in secret storage, never in version control.",
    ).toEqual([]);
  }, 60000);
});
