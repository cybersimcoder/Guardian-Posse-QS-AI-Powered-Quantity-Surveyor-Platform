import { expect, it, vi } from "vitest";
import express from "express";
const query = vi.hoisted(() => vi.fn());
vi.mock("@workspace/db", () => ({ pool: { query } }));
vi.mock("../lib/cloudPilotBootPolicy.js", () => ({ CLOUD_PILOT_BUILD: true }));
// Rate-limit counter expiry has its own non-database interval; isolate the
// communications maintenance scheduler, not that unrelated counter cleanup.
vi.mock("express-rate-limit", () => ({ default: () => (_req: unknown, _res: unknown, next: () => void) => next() }));
import { customerCommsReady } from "./customerCommsStore.js";
import { registerCustomerCommunications } from "../routes/customer-communications.js";
it("cloud-pilot imports and router registration do not create schema or schedule retention", async () => {
  const interval = vi.spyOn(globalThis, "setInterval");
  await customerCommsReady;
  registerCustomerCommunications(express.Router(), { authenticatedMember: async () => null });
  expect(query).not.toHaveBeenCalled();
  expect(interval).not.toHaveBeenCalled();
  interval.mockRestore();
});
