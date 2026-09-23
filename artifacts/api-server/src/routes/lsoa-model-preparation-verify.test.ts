import { describe, expect, it } from "vitest";
import { issuePreparationTicket } from "./sovereign-package.js";
import { isAuthenticReadyLoraOfflineTicket } from "./lsoa-model-preparation-verify.js";

describe("native Mac preparation ticket verification", () => {
  it("accepts only an authentic READY_TO_EXECUTE offline LoRA row", () => {
    process.env.SESSION_SECRET = "focused-verification-test-secret";
    const preparationId = "prep_mac_1";
    const payload = {
      preparationId,
      mode: "offline",
      trainingMode: "lora",
      sourceScopeDigest: "sha256:" + "a".repeat(64),
    };
    const planTicket = issuePreparationTicket(payload);
    const row = {
      preparation_id: preparationId,
      status: "READY_TO_EXECUTE",
      training_mode: "lora",
      mode: "offline",
      request_json: { planTicket, ticketPayload: payload },
    };
    expect(isAuthenticReadyLoraOfflineTicket(row, preparationId, planTicket)).toBe(true);
    expect(isAuthenticReadyLoraOfflineTicket(row, preparationId, planTicket + "x")).toBe(false);
    expect(isAuthenticReadyLoraOfflineTicket({ ...row, status: "RUNNING" }, preparationId, planTicket)).toBe(false);
    expect(isAuthenticReadyLoraOfflineTicket({ ...row, training_mode: "context" }, preparationId, planTicket)).toBe(false);
  });

  it("rejects a forged or mismatched stored payload", () => {
    process.env.SESSION_SECRET = "focused-verification-test-secret";
    const preparationId = "prep_mac_2";
    const payload = { preparationId, mode: "offline", trainingMode: "lora" };
    const planTicket = issuePreparationTicket(payload);
    const row = {
      preparation_id: preparationId,
      status: "READY_TO_EXECUTE",
      training_mode: "lora",
      mode: "offline",
      request_json: { planTicket, ticketPayload: { ...payload, preparationId: "other" } },
    };
    expect(isAuthenticReadyLoraOfflineTicket(row, preparationId, planTicket)).toBe(false);
  });
});