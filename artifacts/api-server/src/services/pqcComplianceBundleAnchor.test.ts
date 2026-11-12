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

describe("PQCB anchor freshness is separate from historical integrity", () => {
  const nowMs = Date.parse("2026-11-06T12:00:00.000Z");
  const maxAgeMs = 60_000;
  const state = { count: 2, headTag: anchor.headTag, tags: [tag("a"), anchor.headTag], truncated: false };
  const atAge = (ageMs: number) => ({ ...anchor, anchoredAt: new Date(nowMs - ageMs).toISOString() });

  it("never calls an intact historical anchor fresh without an explicit policy", () => {
    const result = comparePqcbAnchor(anchor, state, { nowMs });
    expect(result.status).toBe("intact");
    expect(result.freshness).toMatchObject({ status: "policy-unconfigured", satisfiesPolicy: false });
  });
  it("marks an ancient intact anchor stale without rewriting its date", () => {
    const ancient = { ...anchor, anchoredAt: "2000-01-01T00:00:00.000Z" };
    const result = comparePqcbAnchor(ancient, state, { nowMs, maxAgeMs });
    expect(result.status).toBe("intact");
    expect(result.freshness.status).toBe("stale");
    expect(result.freshness.satisfiesPolicy).toBe(false);
    expect(ancient.anchoredAt).toBe("2000-01-01T00:00:00.000Z");
  });
  it.each([0, 60_000])("accepts an observation at age %i within the selected window", age => {
    expect(comparePqcbAnchor(atAge(age), state, { nowMs, maxAgeMs }).freshness)
      .toMatchObject({ status: "fresh", satisfiesPolicy: true, ageMs: age, maxAgeMs });
  });
  it("rejects an observation just outside the window", () => {
    expect(comparePqcbAnchor(atAge(60_001), state, { nowMs, maxAgeMs }).freshness.status).toBe("stale");
  });
  it.each(["not-a-date", "2026-11-07T12:00:00.000Z"])("fails closed on invalid/future time %s", anchoredAt => {
    expect(comparePqcbAnchor({ ...anchor, anchoredAt }, state, { nowMs, maxAgeMs }).freshness)
      .toMatchObject({ status: "invalid", satisfiesPolicy: false });
  });
  it.each([0, -1, NaN, Infinity, 1.5])("fails closed for invalid policy %s", value => {
    expect(comparePqcbAnchor(atAge(0), state, { nowMs, maxAgeMs: value }).freshness.status).toBe("invalid");
  });
  it("reports missing rather than fresh for an absent anchor", () => {
    expect(comparePqcbAnchor(null, state, { nowMs, maxAgeMs }).freshness.status).toBe("missing");
  });
  it.each([
    { ...state, truncated: true },
    { ...state, count: 1, tags: [tag("a")] },
    { ...state, tags: [tag("a"), tag("c")] },
  ])("does not let a recent timestamp override a broken/partial history", badState => {
    expect(comparePqcbAnchor(atAge(0), badState, { nowMs, maxAgeMs }).freshness)
      .toMatchObject({ status: "indeterminate", satisfiesPolicy: false });
  });
});