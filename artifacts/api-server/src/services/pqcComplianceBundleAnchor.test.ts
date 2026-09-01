import { describe, expect, it } from "vitest";
import {
  comparePqcbAnchor,
  type PqcbAnchor,
} from "./pqcComplianceBundleAnchor.js";

const tag = (value: string) => value.repeat(64);
const anchor: PqcbAnchor = {
  count: 2,
  headTag: tag("b"),
  anchoredAt: "2026-09-01T12:00:00.000Z",
};

describe("PQCB external head anchor", () => {
  it("accepts a chain that still contains the anchored head", () => {
    const result = comparePqcbAnchor(anchor, {
      count: 3,
      headTag: tag("c"),
      tags: [tag("a"), tag("b"), tag("c")],
      truncated: false,
    });
    expect(result.status).toBe("intact");
  });

  it("detects tail truncation below the anchored count", () => {
    const result = comparePqcbAnchor(anchor, {
      count: 1,
      headTag: tag("a"),
      tags: [tag("a")],
      truncated: false,
    });
    expect(result.status).toBe("tail-truncated");
  });

  it("detects rewritten history when the anchored head disappears", () => {
    const result = comparePqcbAnchor(anchor, {
      count: 3,
      headTag: tag("d"),
      tags: [tag("a"), tag("c"), tag("d")],
      truncated: false,
    });
    expect(result.status).toBe("rewritten");
  });

  it("refuses a verdict from a partial history read", () => {
    const result = comparePqcbAnchor(anchor, {
      count: 200_000,
      headTag: tag("f"),
      tags: [],
      truncated: true,
    });
    expect(result.status).toBe("indeterminate");
  });
});