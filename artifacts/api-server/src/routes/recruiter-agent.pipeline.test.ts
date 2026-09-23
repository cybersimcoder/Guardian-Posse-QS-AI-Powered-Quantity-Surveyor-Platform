import { describe, expect, it } from "vitest";
import { shouldCreatePipelineCard } from "./recruiter-agent.js";

describe("scout-run pipeline materialization", () => {
  it("creates one new card when no owner-scoped card exists", () => {
    expect(shouldCreatePipelineCard(0)).toBe(true);
  });

  it("does not duplicate or downgrade an existing card on repeat/concurrent runs", () => {
    // Both callers observe the same owner/contact key; the transaction lock
    // plus atomic ON CONFLICT path means only the first can create a card.
    expect(shouldCreatePipelineCard(1, "new")).toBe(false);
    expect(shouldCreatePipelineCard(1, "interview")).toBe(false);
    expect(shouldCreatePipelineCard(1, "hired")).toBe(false);
  });
});