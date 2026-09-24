import { createHash, webcrypto } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createHnsReport } from "./hns-report";

const hashText = (value: string) => createHash("sha256").update(value).digest("hex");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createHnsReport", () => {
  it("hashes only API-returned deployment and event receipts and separates the local report digest", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const result = await createHnsReport({
      ok: true,
      posture: {
        home_id: "HOME-42",
        posture: "amber",
        lockdown_active: false,
        deployed_at: "2026-04-01T10:00:00.000Z",
        updated_at: "2026-04-02T10:00:00.000Z",
        hnsvb_receipt: "a".repeat(64),
        hnszn_receipt: null,
        hnsgm_receipt: "",
        hnsgf_receipt: "f".repeat(64),
      },
      events: [{
        event_type: "lockdown",
        layer: "ALL",
        receipt: "b".repeat(64),
        created_at: "2026-04-02T11:00:00.000Z",
      }, { event_type: "empty", receipt: null }],
    }, "2026-04-03T12:00:00.000Z");

    expect(result.homeId).toBe("HOME-42");
    expect(result.receipts.map(receipt => receipt.code)).toEqual(["HNSVB-CR", "HNSGF-CR", "ALL"]);
    expect(result.receipts.map(receipt => receipt.sha256OfReceiptText)).toEqual([
      hashText("a".repeat(64)),
      hashText("f".repeat(64)),
      hashText("b".repeat(64)),
    ]);
    expect(result.sovereignPiHeartbeat.status).toBe("unavailable");
    expect(result.sovereignPiHeartbeat.explanation).toMatch(/does not expose/i);
    expect(result.sovereignPiHeartbeat.setupGuidance).toMatch(/Enroll the Sovereign Pi/i);

    const { reportDigestSha256, reportDigestScope, ...digestInput } = result;
    expect(reportDigestSha256).toBe(hashText(JSON.stringify(digestInput)));
    expect(reportDigestSha256).not.toBe(result.receipts[0].value);
    expect(reportDigestScope).toMatch(/calculated locally/i);
  });

  it("does not invent receipts when the API has no receipt values", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const result = await createHnsReport({ ok: true, posture: { home_id: "HOME-EMPTY" }, events: [] });
    expect(result.receipts).toEqual([]);
  });

  it("rejects failed or malformed posture API responses", async () => {
    vi.stubGlobal("crypto", webcrypto);
    await expect(createHnsReport({ ok: false, error: "Home ID not found" }))
      .rejects.toThrow("Home ID not found");
    await expect(createHnsReport({ ok: true, posture: {} }))
      .rejects.toThrow("did not contain a home ID");
  });
});