import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  sequence: 0,
  queued: [] as any[],
  executeRows: [] as any[],
  executeCalls: [] as any[],
  updateRows: [] as any[],
  selected: [] as any[],
}));

vi.mock("drizzle-orm", () => ({
  and: (...x: unknown[]) => x, eq: (...x: unknown[]) => x, inArray: (...x: unknown[]) => x,
  isNotNull: (...x: unknown[]) => x, or: (...x: unknown[]) => x,
  sql: (strings: TemplateStringsArray, ...values: unknown[]) => ({ strings, values }),
}));
vi.mock("@workspace/db", () => {
  const chain = (rows: any[]) => ({ where: () => ({ returning: async () => rows }), returning: async () => rows });
  return {
    fpePiNodes: { nodeId:"nodeId", orchestrationCredentialHash:"credential", lastCommandSequence:"sequence" },
    fpePiCommands: { commandId:"commandId", nodeId:"nodeId", status:"status", leaseToken:"leaseToken", leaseExpiresAt:"leaseExpiresAt", expiresAt:"expiresAt" },
    db: {
      transaction: async (fn: any) => fn({
        update: () => ({ set: () => ({ where: () => ({ returning: async () => ++state.sequence ? [{ sequence: state.sequence }] : [] }) }) }),
        insert: () => ({ values: async (value: any) => { state.queued.push(value); } }),
      }),
      execute: async (query: any) => { state.executeCalls.push(query); return { rows: state.executeRows }; },
      update: () => ({ set: () => ({ where: () => ({ returning: async () => state.updateRows }) }) }),
      select: () => ({ from: () => ({ where: () => ({ limit: async () => state.selected }) }) }),
    },
  };
});

import { acknowledgePiCommand, leasePiCommand, queuePiCommand, queuePiCommandInTransaction } from "./piCommandLifecycle.js";

describe("Pi command lifecycle", () => {
  beforeEach(() => { state.sequence=0; state.queued=[]; state.executeRows=[]; state.executeCalls=[]; state.updateRows=[]; state.selected=[]; });

  it("allocates monotonically sequenced queued envelopes", async () => {
    const first = await queuePiCommand({ nodeId:"pi-a", operation:"status.collect", parameters:{}, ttlSeconds:30, requestedBy:"admin" });
    const second = await queuePiCommand({ nodeId:"pi-a", operation:"telemetry.flush", parameters:{}, ttlSeconds:30, requestedBy:"admin" });
    expect(first.command.sequence).toBe(1);
    expect(second.command.sequence).toBe(2);
    expect(state.queued.map(x => x.sequence)).toEqual([1,2]);
    expect(first.commandHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("refuses queueing for a node whose credential update did not match", async () => {
    const tx = { update: () => ({ set: () => ({ where: () => ({ returning: async () => [] }) }) }) };
    await expect(queuePiCommandInTransaction({nodeId:"gone",operation:"status.collect",parameters:{},ttlSeconds:30,requestedBy:"x"}, tx)).rejects.toThrow("node_not_enrolled");
  });

  it("leases the earliest command and can redeliver an expired delivered lease", async () => {
    state.executeRows=[{command_id:"00000000-0000-4000-8000-000000000001",node_id:"pi-a",sequence:4,operation:"status.collect",parameters:{},issued_at:"2025-01-01T00:00:00.000Z",expires_at:"2030-01-01T00:00:00.000Z",approval_reference:"APR",proposal_hash:null}];
    const leased=await leasePiCommand("pi-a");
    expect(leased?.command.sequence).toBe(4);
    expect(leased?.leaseToken).toMatch(/^[0-9a-f-]{36}$/);
    // The production lease query deliberately includes stale delivered rows.
    expect(String(state.executeCalls[0].strings.join(""))).toContain("status='delivered'");
  });

  it("makes accepted ACKs idempotent but rejects invalid terminal transitions", async () => {
    state.updateRows=[];
    state.selected=[{commandId:"cmd"}];
    await expect(acknowledgePiCommand("pi-a","cmd","accepted","",{})).resolves.toMatchObject({idempotent:true});
    state.selected=[];
    await expect(acknowledgePiCommand("pi-a","cmd","succeeded","lease",{})).rejects.toThrow("unknown_or_final_command");
  });

  it("records a terminal ACK only from accepted state", async () => {
    state.updateRows=[{commandId:"cmd"}];
    const result=await acknowledgePiCommand("pi-a","cmd","failed","", { reason:"bounded" });
    expect(result).toMatchObject({idempotent:false});
    expect(result.resultHash).toMatch(/^[a-f0-9]{64}$/);
  });
});