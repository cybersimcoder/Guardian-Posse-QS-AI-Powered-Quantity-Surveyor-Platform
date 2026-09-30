import { beforeEach, describe, expect, it, vi } from "vitest";

const { dbExecute, txExecute } = vi.hoisted(() => ({
  dbExecute: vi.fn(),
  txExecute: vi.fn(),
}));

vi.mock("@workspace/db", () => ({
  db: {
    execute: dbExecute,
    transaction: vi.fn((callback: (tx: { execute: typeof txExecute }) => unknown) =>
      callback({ execute: txExecute })),
  },
  auditLogsTable: {},
}));

import { claimReviewedMessage, draftHash } from "./outreachReviewService.js";

const queryText = (query: any) =>
  (query?.queryChunks ?? []).map((chunk: any) => String(chunk?.value ?? chunk)).join(" ");

describe("claimReviewedMessage", () => {
  beforeEach(() => {
    dbExecute.mockResolvedValue({ rows: [] });
    txExecute.mockReset();
  });

  it("denies drafts with no review and rejected reviews", async () => {
    txExecute
      .mockResolvedValueOnce({ rows: [{ id: 7, subject: "Hello", body_md: "Draft body" }] })
      .mockResolvedValueOnce({ rows: [] });

    expect(await claimReviewedMessage(7, "Hello", "Draft body", "owner@example.com")).toBeNull();
    expect(queryText(txExecute.mock.calls[1][0])).toContain("status = 'approved'");
    expect(txExecute).toHaveBeenCalledTimes(2);
  });

  it("denies a changed draft even if an older approved review exists", async () => {
    txExecute.mockResolvedValueOnce({
      rows: [{ id: 7, subject: "Changed subject", body_md: "Draft body" }],
    });

    expect(await claimReviewedMessage(7, "Hello", "Draft body", "owner@example.com")).toBeNull();
    expect(txExecute).toHaveBeenCalledTimes(1);
  });

  it("claims only an exactly approved draft and moves it to sending without sending", async () => {
    txExecute
      .mockResolvedValueOnce({ rows: [{ id: 7, subject: "Hello", body_md: "Draft body" }] })
      .mockResolvedValueOnce({ rows: [{ approved: 1 }] })
      .mockResolvedValueOnce({ rows: [{ id: 7, status: "sending" }] });

    const result = await claimReviewedMessage(7, "Hello", "Draft body", "owner@example.com");

    expect(result).toEqual({ id: 7, status: "sending" });
    const approvalQuery = txExecute.mock.calls[1][0];
    expect(queryText(approvalQuery)).toContain("subject_hash");
    expect(queryText(approvalQuery)).toContain("body_hash");
    expect(queryText(approvalQuery)).toContain("requester_email");
    expect(queryText(approvalQuery)).toContain("owner@example.com");
    expect(queryText(approvalQuery)).toContain(draftHash("Hello"));
    expect(queryText(approvalQuery)).toContain(draftHash("Draft body"));
    expect(queryText(txExecute.mock.calls[2][0])).toContain("status = 'sending'");
    expect(txExecute).toHaveBeenCalledTimes(3);
  });

  it("denies a stale approval whose hashes do not match the current draft", async () => {
    txExecute
      .mockResolvedValueOnce({ rows: [{ id: 7, subject: "Hello", body_md: "Draft body" }] })
      .mockResolvedValueOnce({ rows: [] }); // the older approval's hashes are not an exact match

    expect(await claimReviewedMessage(7, "Hello", "Draft body", "owner@example.com")).toBeNull();
    expect(txExecute).toHaveBeenCalledTimes(2);
  });

  it("scopes the claim to the authenticated owner's contact and sequence", async () => {
    txExecute.mockResolvedValueOnce({ rows: [] });

    expect(await claimReviewedMessage(7, "Hello", "Draft body", "other@example.com")).toBeNull();
    const scopedLookup = queryText(txExecute.mock.calls[0][0]);
    expect(scopedLookup).toContain("owner_email");
    expect(scopedLookup).toContain("created_by");
    expect(txExecute).toHaveBeenCalledTimes(1);
  });

  it("hashes both exact subject and body content", () => {
    expect(draftHash("Hello")).not.toBe(draftHash("hello"));
    expect(draftHash("Draft body")).not.toBe(draftHash("Draft body\n"));
  });
});