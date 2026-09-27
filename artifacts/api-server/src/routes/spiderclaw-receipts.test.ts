import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { validateSpiderClawIntakeEvent } from "./spiderclaw-receipts.js";

function eventFixture() {
  const body = {
    sequence: 1,
    timestamp: "2025-01-01T00:00:00.000Z",
    eventId: "11111111-1111-4111-8111-111111111111",
    event: "workflow.completed",
    previousHash: null,
    metadata: { outputHash: "a".repeat(64), outcome: "completed" },
  };
  return {
    ...body,
    hash: createHash("sha256").update(JSON.stringify(body)).digest("hex"),
  };
}

describe("SpiderClaw Hub event receipt intake validation", () => {
  it("accepts a valid local journal event and rejects altered or unsafe event data", () => {
    const event = eventFixture();
    expect(validateSpiderClawIntakeEvent(event)).toEqual(event);
    expect(validateSpiderClawIntakeEvent({ ...event, event: "tampered" })).toBeNull();
    expect(validateSpiderClawIntakeEvent({ ...event, metadata: { prompt: "must not be accepted" } })).toBeNull();
    expect(validateSpiderClawIntakeEvent({ ...event, extra: "field" })).toBeNull();
  });
});