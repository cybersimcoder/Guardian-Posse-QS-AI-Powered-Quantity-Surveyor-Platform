import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { getTableName } from "drizzle-orm";
import { ETEBA_TRIP } from "../services/etebaConference.js";

const store = vi.hoisted(() => ({ trip: null as Record<string, any> | null, interactions: [] as Record<string, any>[], contacts: [] as Record<string, any>[], links: [] as Record<string, any>[] }));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (_req: any, _res: any, next: any) => next(),
  getUserEmail: () => "convention-fixture@example.test",
}));
vi.mock("../services/crmAuditLog.js", () => ({ appendCrmAuditLogInTransaction: vi.fn(async () => {}) }));
vi.mock("@workspace/db", () => {
  const db: any = {
    transaction: async (run: any) => {
      const saved = structuredClone(store);
      try { return await run(db); }
      catch (error) { Object.assign(store, saved); throw error; }
    },
    execute: vi.fn(async () => ({})),
    select: vi.fn(() => {
      let table: any;
      const rows = () => getTableName(table) === "convention_trips" ? (store.trip ? [store.trip] : [])
        : getTableName(table) === "crm_contacts" ? store.contacts
        : getTableName(table) === "convention_contact_links" ? store.links : [...store.interactions].reverse();
      const chain: any = {
        from(value: any) { table = value; return chain; },
        where() { return chain; }, orderBy() { return chain; }, for() { return chain; },
        limit(n: number) { return Promise.resolve(rows().slice(0, n)); },
        then(resolve: any, reject: any) { return Promise.resolve(rows()).then(resolve, reject); },
      };
      return chain;
    }),
    insert: vi.fn((table: any) => ({
      values: (value: any) => { const result: any = { onConflictDoNothing() { return result; }, returning: async () => {
        if (getTableName(table) === "convention_trips") store.trip = { ...value };
        else if (getTableName(table) === "crm_contacts") {
          value = { ...value, id: store.contacts.length + 1 };
          store.contacts.push(value);
        }
        else if (getTableName(table) === "convention_contact_links") {
          if (store.links.some(link => link.interactionId === value.interactionId)) return [];
          store.links.push({ ...value });
        } else store.interactions.push({ ...value });
        return [value];
      } }; return result; },
    })),
    update: vi.fn((table: any) => ({ set: (patch: any) => ({
      where: () => {
        if (getTableName(table) === "crm_contacts") Object.assign(store.contacts[0], patch);
        else store.trip = { ...store.trip, ...patch };
        return { returning: async () => [store.trip] };
      },
    }) })),
  };
  return { db };
});
import router from "./convention.js";

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use("/convention", router);
  server = await new Promise<Server>(resolve => {
    const running = app.listen(0, "127.0.0.1", () => resolve(running));
  });
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/convention`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>(resolve => server.close(() => resolve()));
});
beforeEach(() => {
  store.trip = { ...ETEBA_TRIP, name: "DOE National Laboratory / Energy Convention 2026",
    city: "Washington, D.C.", venue: "Walter E. Washington Convention Center", crtaReceiptHash: "retained-genesis", boothNumber: "B17" };
  store.interactions = [{ id: "retained-contact", tripId: ETEBA_TRIP.id, attendeePhone: "+1 865 555 0101", chainPosition: 1, crtaReceiptHash: "retained-history" }];
  store.contacts = [];
  store.links = [];
});

describe("convention persistence against disposable storage", () => {
  it("corrects existing metadata idempotently without replacing contact history or genesis", async () => {
    const original = structuredClone(store.interactions);
    const first = await (await fetch(`${base}/bootstrap`, { method: "POST" })).json();
    expect(first.trip).toMatchObject({ name: "ETEBA 2026", city: "Knoxville, TN", boothNumber: "B17", crtaReceiptHash: "retained-genesis" });
    expect(store.interactions).toEqual(original);
    const repeat = await (await fetch(`${base}/bootstrap`, { method: "POST" })).json();
    expect(repeat.seeded).toBe(false);
    expect(repeat.updated).toBeUndefined();
  });
  it("saves a formatted phone number and returns it on a subsequent list read", async () => {
    const response = await fetch(`${base}/trips/${ETEBA_TRIP.id}/interactions`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attendeeName: "Test Operator", attendeePhone: " +1 865 555 0100 ext. 12 ", interactionType: "contact" }),
    });
    expect(response.status).toBe(200);
    expect((await response.json()).interaction.attendeePhone).toBe("+1 865 555 0100 ext. 12");
    const reread = await (await fetch(`${base}/trips/${ETEBA_TRIP.id}/interactions`)).json();
    expect(reread).toEqual(expect.arrayContaining([expect.objectContaining({ attendeePhone: "+1 865 555 0100 ext. 12" })]));
  });
  it("rejects a non-text phone without writing an interaction", async () => {
    const response = await fetch(`${base}/trips/${ETEBA_TRIP.id}/interactions`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attendeePhone: { invalid: true } }),
    });
    expect(response.status).toBe(400);
    expect(store.interactions).toHaveLength(1);
  });
});
