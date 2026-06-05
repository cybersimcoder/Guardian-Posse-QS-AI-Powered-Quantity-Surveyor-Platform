import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  compareAnchor,
  readLatestAnchor,
  type ChainAnchor,
} from "./audit-anchor.js";

const anchor = (over: Partial<ChainAnchor> = {}): ChainAnchor => ({
  stream: "enclave-security",
  headId: 10,
  headMac: "mac-10",
  count: 3,
  anchoredAt: "2026-06-05T00:00:00.000Z",
  ...over,
});

describe("compareAnchor (pure tail-truncation logic)", () => {
  it("reports no-anchor when there is no prior checkpoint", () => {
    const r = compareAnchor(null, {
      headMac: "mac-10",
      count: 3,
      macs: ["mac-8", "mac-9", "mac-10"],
    });
    expect(r.status).toBe("no-anchor");
  });

  it("reports intact when the chain still contains the anchored head and is not shorter", () => {
    const r = compareAnchor(anchor(), {
      headMac: "mac-12",
      count: 5,
      macs: ["mac-8", "mac-9", "mac-10", "mac-11", "mac-12"],
    });
    expect(r.status).toBe("intact");
  });

  it("reports tail-truncated when the chain is now shorter than the anchor", () => {
    const r = compareAnchor(anchor({ count: 5, headMac: "mac-12" }), {
      headMac: "mac-10",
      count: 3,
      macs: ["mac-8", "mac-9", "mac-10"],
    });
    expect(r.status).toBe("tail-truncated");
  });

  it("reports rewritten when the anchored head MAC is gone but length is preserved", () => {
    const r = compareAnchor(anchor(), {
      headMac: "mac-99",
      count: 3,
      macs: ["mac-7x", "mac-8x", "mac-99"],
    });
    expect(r.status).toBe("rewritten");
  });

  it("treats a null-headMac anchor as intact when length holds (nothing to find)", () => {
    const r = compareAnchor(anchor({ headMac: null, count: 0 }), {
      headMac: "mac-1",
      count: 1,
      macs: ["mac-1"],
    });
    expect(r.status).toBe("intact");
  });
});

describe("anchor file persistence", () => {
  let dir: string;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("readLatestAnchor returns the last matching line and ignores other streams/garbage", () => {
    dir = mkdtempSync(path.join(tmpdir(), "anchor-"));
    const file = path.join(dir, "audit-anchors.jsonl");
    writeFileSync(
      file,
      [
        JSON.stringify(anchor({ count: 1, headMac: "a1" })),
        "not json",
        JSON.stringify({ ...anchor({ count: 9 }), stream: "other-stream" }),
        JSON.stringify(anchor({ count: 4, headMac: "a4" })),
        "",
      ].join("\n"),
      "utf8",
    );
    const latest = readLatestAnchor("enclave-security", dir);
    expect(latest?.count).toBe(4);
    expect(latest?.headMac).toBe("a4");
  });

  it("readLatestAnchor returns null when no anchor file exists", () => {
    dir = mkdtempSync(path.join(tmpdir(), "anchor-"));
    expect(readLatestAnchor("enclave-security", dir)).toBeNull();
    expect(readFileSync).toBeTypeOf("function");
  });
});
