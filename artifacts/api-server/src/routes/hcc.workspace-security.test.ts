import express from "express";
import type { Request, Response } from "express";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  poolQuery: vi.fn(),
  clientQuery: vi.fn(async () => ({ rows: [], rowCount: 0 })),
  insertedCommand: null as unknown[] | null,
  deliveredCommand: null as Record<string, unknown> | null,
  dbNow: Date.now(),
  pollCommands: [] as Array<Record<string, unknown>>,
  ack: {
    nodeId: "node-a",
    workspace: "workspace-a",
    secret: "node-a-secret",
    commandId: "cmd-1",
    challenge: "a".repeat(64),
    status: "sent",
    challengeIssuedAt: new Date(),
    lastSequence: 0,
    ackBodyHash: null,
    ackSequence: null,
    crtaCr: null,
  },
}));

vi.mock("@workspace/db", () => ({
  pool: {
    query: (...args: unknown[]) => harness.poolQuery(...args),
    connect: async () => ({
      query: (...args: unknown[]) => harness.clientQuery(...args),
      release: () => undefined,
    }),
  },
}));

vi.mock("./white-label-telemetry.js", () => ({
  requireWorkspaceAccess: async (req: Request, res: Response, requestedSlug: string) => {
    const workspace = req.header("x-test-workspace");
    const userId = req.header("x-test-user");
    if (!userId) {
      res.status(401).json({ error: "authentication_required" });
      return null;
    }
    if (!workspace || workspace !== requestedSlug) {
      res.status(403).json({ error: "workspace_access_required" });
      return null;
    }
    return {
      partner: { slug: workspace, name: `Workspace ${workspace}` },
      identity: { userId, email: null },
      role: req.header("x-test-role") ?? "viewer",
    };
  },
}));

let server: Server;
let baseUrl = "";
let canonicalHccAck: typeof import("./hcc.js")["canonicalHccAck"];

beforeAll(async () => {
  const { hccPublicRouter, canonicalHccAck: canonicalizeAck } = await import("./hcc.js");
  canonicalHccAck = canonicalizeAck;
  const app = express();
  app.use(express.json());
  app.use(hccPublicRouter);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

beforeEach(() => {
  harness.insertedCommand = null;
  harness.deliveredCommand = null;
  harness.dbNow = Date.now();
  harness.pollCommands = [{
    id: "workspace-a-command",
    node_id: "node-a",
    wl_id: "workspace-a",
    command_type: "status",
    payload: null,
    issued_at: new Date(),
    status: "pending",
    delivery_lease_until: null,
    ack_challenge: null,
    ack_challenge_issued_at: null,
  }];
  harness.ack = {
    nodeId: "node-a",
    workspace: "workspace-a",
    secret: "node-a-secret",
    commandId: "cmd-1",
    challenge: "a".repeat(64),
    status: "sent",
    challengeIssuedAt: new Date(),
    lastSequence: 0,
    ackBodyHash: null,
    ackSequence: null,
    crtaCr: null,
  };
  harness.clientQuery.mockReset().mockImplementation(async (sqlValue: unknown, values?: unknown[]) => {
    const sql = String(sqlValue);
    if (sql.includes("SELECT id, command_type, payload, issued_at") && sql.includes("FROM hcc_commands")) {
      const commands = harness.pollCommands.filter(command =>
        command.node_id === values?.[0]
        && command.wl_id === values?.[1]
        && (command.status === "pending"
          || (command.status === "sent"
            && (!command.delivery_lease_until
              || new Date(String(command.delivery_lease_until)).getTime() <= harness.dbNow))),
      ).slice(0, 10);
      return {
        rows: commands.map(({ id, command_type, payload, issued_at }) => ({ id, command_type, payload, issued_at })),
        rowCount: commands.length,
      };
    }
    if (sql.includes("SET status = 'sent'") && sql.includes("RETURNING id, node_id, wl_id")) {
      const command = harness.pollCommands.find(item =>
        item.id === values?.[0]
        && item.node_id === values?.[1]
        && item.wl_id === values?.[3]
        && (item.status === "pending"
          || (item.status === "sent"
            && (!item.delivery_lease_until
              || new Date(String(item.delivery_lease_until)).getTime() <= harness.dbNow))),
      );
      if (command) {
        command.status = "sent";
        command.ack_challenge = String(values?.[2]);
        command.ack_challenge_issued_at = new Date(harness.dbNow);
        command.delivery_lease_until = new Date(harness.dbNow + 5 * 60_000);
      }
      const row = command ? {
        id: command.id,
        node_id: command.node_id,
        wl_id: command.wl_id,
        command_type: command.command_type,
        payload: command.payload,
        issued_at: command.issued_at,
        ack_challenge: command.ack_challenge,
      } : null;
      harness.deliveredCommand = row;
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    if (sql.includes("SELECT wl_id, last_sequence FROM hcc_node_ack_sequences")) {
      return { rows: [{ wl_id: harness.ack.workspace, last_sequence: harness.ack.lastSequence }], rowCount: 1 };
    }
    if (sql.includes("SELECT id, node_id, wl_id, status, ack_challenge, ack_challenge_issued_at")) {
      const matches = values?.[0] === harness.ack.commandId
        && values?.[1] === harness.ack.nodeId
        && values?.[2] === harness.ack.workspace;
      return {
        rows: matches ? [{
          id: harness.ack.commandId,
          node_id: harness.ack.nodeId,
          wl_id: harness.ack.workspace,
          status: harness.ack.status,
          ack_challenge: harness.ack.challenge,
          ack_challenge_issued_at: harness.ack.challengeIssuedAt,
          ack_body_hash: harness.ack.ackBodyHash,
          ack_sequence: harness.ack.ackSequence,
          crta_cr: harness.ack.crtaCr,
        }] : [],
        rowCount: matches ? 1 : 0,
      };
    }
    if (sql.includes("UPDATE hcc_commands")) {
      const matches = values?.[5] === harness.ack.commandId
        && values?.[6] === harness.ack.nodeId
        && values?.[7] === harness.ack.workspace
        && values?.[8] === harness.ack.challenge
        && harness.ack.status === "sent";
      if (matches) {
        harness.ack.status = String(values?.[0]);
        harness.ack.ackBodyHash = String(values?.[3]);
        harness.ack.ackSequence = Number(values?.[4]);
        harness.ack.crtaCr = String(values?.[2]);
        const polledCommand = harness.pollCommands.find(command => command.id === harness.ack.commandId);
        if (polledCommand) polledCommand.status = String(values?.[0]);
      }
      return { rows: [], rowCount: matches ? 1 : 0 };
    }
    if (sql.includes("UPDATE hcc_node_ack_sequences")) {
      harness.ack.lastSequence = Number(values?.[1]);
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });
  harness.poolQuery.mockReset().mockImplementation(async (sqlValue: unknown, values?: unknown[]) => {
    const sql = String(sqlValue);
    if (sql.includes("SELECT w.node_id")) {
      const nodes = [
        {
          node_id: "node-a",
          wl_id: "workspace-a",
          current_version: "1",
          target_version: null,
          last_check_at: new Date().toISOString(),
          last_ack_at: null,
          ack_status: null,
          ip_addr: "10.0.0.1",
          hostname: "node-a",
          arc_hmac_secret: "not-returned",
          pending_cmds: 0,
          open_alerts: 0,
        },
        {
          node_id: "node-b",
          wl_id: "workspace-b",
          current_version: "1",
          target_version: null,
          last_check_at: new Date().toISOString(),
          last_ack_at: null,
          ack_status: null,
          ip_addr: "foreign-workspace-secret-ip",
          hostname: "node-b",
          arc_hmac_secret: "not-returned",
          pending_cmds: 0,
          open_alerts: 0,
        },
      ];
      return {
        rows: nodes.filter(node => node.wl_id === values?.[0]),
        rowCount: 1,
      };
    }
    if (sql.includes("SELECT 1 FROM wup_node_states WHERE node_id = $1 AND wl_id = $2 AND arc_hmac_secret IS NOT NULL")) {
      return { rows: values?.[0] === "node-a" && values?.[1] === "workspace-a" ? [{ present: 1 }] : [], rowCount: 1 };
    }
    if (sql.includes("SELECT arc_hmac_secret, wl_id FROM wup_node_states WHERE node_id = $1")) {
      const nodeId = values?.[0];
      return {
        rows: typeof nodeId === "string" ? [{
          arc_hmac_secret: nodeId === harness.ack.nodeId ? harness.ack.secret : `${nodeId}-secret`,
          wl_id: "workspace-a",
        }] : [],
        rowCount: 1,
      };
    }
    if (sql.includes("INSERT INTO hcc_commands")) {
      harness.insertedCommand = values ?? null;
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });
});

describe("HCC workspace security boundary", () => {
  it("denies anonymous and foreign-workspace fleet, alerts, audit, acknowledgements and cancellation", async () => {
    for (const [path, method] of [
      ["/hcc/fleet?wlId=workspace-b", "GET"],
      ["/hcc/alerts?wlId=workspace-b", "GET"],
      ["/hcc/audit?wlId=workspace-b", "GET"],
      ["/hcc/alerts/foreign/ack", "POST"],
      ["/hcc/command/foreign?wlId=workspace-b", "DELETE"],
    ]) {
      const options = { method, headers: { "Content-Type": "application/json" },
        ...(method === "POST" ? { body: JSON.stringify({ wlId: "workspace-b" }) } : {}) };
      expect((await fetch(`${baseUrl}${path}`, options)).status).toBe(401);
      const denied = await fetch(`${baseUrl}${path}`, { ...options,
        headers: { ...options.headers, "x-test-user": "owner-a", "x-test-workspace": "workspace-a", "x-test-role": "superuser" },
      });
      expect(denied.status).toBe(403);
    }
  });

  it("does not grant command authority from presence or a caller-selected foreign node", async () => {
    const response = await fetch(`${baseUrl}/hcc/command`, {
      method: "POST", headers: { "Content-Type": "application/json",
        "x-test-user": "owner-a", "x-test-workspace": "workspace-a", "x-test-role": "superuser" },
      body: JSON.stringify({ wlId: "workspace-a", nodeId: "node-b", commandType: "status" }),
    });
    expect(response.status).toBe(404);
    expect(harness.insertedCommand).toBeNull();
  });

  it("rejects a caller-selected foreign workspace and returns only the active member workspace fleet", async () => {
    const denied = await fetch(`${baseUrl}/hcc/fleet?wlId=workspace-b`, {
      headers: { "x-test-user": "owner-a", "x-test-workspace": "workspace-a" },
    });
    expect(denied.status).toBe(403);

    const allowed = await fetch(`${baseUrl}/hcc/fleet?wlId=workspace-a`, {
      headers: { "x-test-user": "owner-a", "x-test-workspace": "workspace-a" },
    });
    expect(allowed.status).toBe(200);
    const body = await allowed.json() as { workspace: { slug: string }; nodes: Array<{ wl_id: string; identity_class: string }> };
    expect(body.workspace.slug).toBe("workspace-a");
    expect(body.nodes).toEqual([expect.objectContaining({
      wl_id: "workspace-a",
      identity_class: "legacy_shared_bearer_operational_presence_not_node_signed",
    })]);
    const fleetQuery = harness.poolQuery.mock.calls.find(([sql]) => String(sql).includes("SELECT w.node_id"));
    expect(fleetQuery?.[1]).toEqual(["workspace-a"]);
    expect(String(fleetQuery?.[0])).toContain("WHERE w.wl_id = $1");
  });

  it("streams only authorized workspace nodes and never emits a foreign node IP", async () => {
    const controller = new AbortController();
    const response = await fetch(`${baseUrl}/hcc/fleet/stream?wlId=workspace-a`, {
      headers: { "x-test-user": "owner-a", "x-test-workspace": "workspace-a" },
      signal: controller.signal,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("private");
    const reader = response.body?.getReader();
    expect(reader).toBeDefined();
    let eventText = "";
    while (!eventText.includes('"type":"fleet"')) {
      const chunk = await reader!.read();
      if (chunk.done) break;
      eventText += new TextDecoder().decode(chunk.value);
    }
    controller.abort();
    expect(eventText).toContain('"node_id":"node-a"');
    expect(eventText).not.toContain('"node_id":"node-b"');
    expect(eventText).not.toContain("foreign-workspace-secret-ip");
    const fleetQuery = harness.poolQuery.mock.calls.find(([sql]) => String(sql).includes("SELECT w.node_id"));
    expect(fleetQuery?.[1]).toEqual(["workspace-a"]);
    expect(String(fleetQuery?.[0])).toContain("WHERE w.wl_id = $1");
  });

  it("requires workspace superuser authority and persists the verified actor and canonical workspace on dispatch", async () => {
    const viewerDispatch = await fetch(`${baseUrl}/hcc/command`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-test-user": "member-a",
        "x-test-workspace": "workspace-a",
        "x-test-role": "viewer",
      },
      body: JSON.stringify({ nodeId: "node-a", commandType: "restart", wlId: "workspace-a" }),
    });
    expect(viewerDispatch.status).toBe(403);
    expect(harness.insertedCommand).toBeNull();

    const dispatch = await fetch(`${baseUrl}/hcc/command`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-test-user": "owner-a",
        "x-test-workspace": "workspace-a",
        "x-test-role": "superuser",
      },
      body: JSON.stringify({ nodeId: "node-a", commandType: "status", wlId: "workspace-a" }),
    });
    expect(dispatch.status).toBe(200);
    expect(harness.insertedCommand?.slice(1, 3)).toEqual(["node-a", "workspace-a"]);
    expect(harness.insertedCommand?.[5]).toBe("clerk:owner-a");
  });

  it("uses the legacy HMAC poller credential but queues commands only for its assigned workspace", async () => {
    const window = Math.floor(Date.now() / 300_000);
    const signature = createHmac("sha256", "node-a-secret")
      .update(`hcc:node-a:${window}`)
      .digest("hex");
    const response = await fetch(`${baseUrl}/hcc/commands?nodeId=node-a&hmac=${signature}`);
    expect(response.status).toBe(200);
    const body = await response.json() as {
      authClass: string;
      commands: Array<Record<string, unknown>>;
    };
    expect(body.authClass).toBe("legacy_shared_bearer_hmac_not_node_signed_identity");
    expect(body.commands).toHaveLength(1);
    expect(body.commands[0]).toMatchObject({
      id: "workspace-a-command",
      node_id: "node-a",
      wl_id: "workspace-a",
    });
    expect(body.commands[0].ack_challenge).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(body)).not.toContain("node-a-secret");
    const queuedQuery = harness.clientQuery.mock.calls.find(([sql]) =>
      String(sql).includes("SELECT id, command_type, payload, issued_at"),
    );
    expect(queuedQuery?.[1]).toEqual(["node-a", "workspace-a"]);
    expect(String(queuedQuery?.[0])).toContain("WHERE node_id = $1 AND wl_id = $2");
    expect(String(queuedQuery?.[0])).toContain("status = 'pending'");
    expect(String(queuedQuery?.[0])).toContain("delivery_lease_until <= NOW()");
    expect(String(queuedQuery?.[0])).toContain("LIMIT 10 FOR UPDATE SKIP LOCKED");
  });

  it("recovers a poll response lost after the server leased the command", async () => {
    const window = Math.floor(Date.now() / 300_000);
    const signature = createHmac("sha256", "node-a-secret")
      .update(`hcc:node-a:${window}`)
      .digest("hex");
    const pollUrl = `${baseUrl}/hcc/commands?nodeId=node-a&hmac=${signature}`;

    // The server commits the lease, but the simulated client discards its response.
    const lostResponse = await fetch(pollUrl);
    const firstDelivery = await lostResponse.json() as { commands: Array<Record<string, unknown>> };
    expect(firstDelivery.commands).toHaveLength(1);
    expect(harness.pollCommands[0].status).toBe("sent");
    const originalChallenge = firstDelivery.commands[0].ack_challenge;

    const beforeLeaseExpiry = await fetch(pollUrl);
    expect((await beforeLeaseExpiry.json()).commands).toHaveLength(0);

    harness.dbNow += 5 * 60_000 + 1;
    const recovered = await fetch(pollUrl);
    const recoveredBody = await recovered.json() as { commands: Array<Record<string, unknown>> };
    expect(recoveredBody.commands).toHaveLength(1);
    expect(recoveredBody.commands[0].id).toBe("workspace-a-command");
    expect(recoveredBody.commands[0].ack_challenge).not.toBe(originalChallenge);
    expect(harness.pollCommands[0].status).toBe("sent");
  });

  it("recovers a mid-batch restart without losing later ping commands", async () => {
    harness.pollCommands = [
      {
        id: "restart-command", node_id: "node-a", wl_id: "workspace-a",
        command_type: "restart", payload: null, issued_at: new Date(0),
        status: "pending", delivery_lease_until: null,
      },
      {
        id: "ping-command", node_id: "node-a", wl_id: "workspace-a",
        command_type: "ping", payload: null, issued_at: new Date(1),
        status: "pending", delivery_lease_until: null,
      },
    ];
    const window = Math.floor(Date.now() / 300_000);
    const signature = createHmac("sha256", "node-a-secret")
      .update(`hcc:node-a:${window}`)
      .digest("hex");
    const pollUrl = `${baseUrl}/hcc/commands?nodeId=node-a&hmac=${signature}`;
    const firstPoll = await fetch(pollUrl);
    const batch = await firstPoll.json() as { commands: Array<Record<string, unknown>> };
    expect(batch.commands.map(command => command.id)).toEqual(["restart-command", "ping-command"]);

    // Model the restart command's accepted ACK and the daemon replacing itself
    // before it handles the second response entry.
    harness.ack.commandId = "restart-command";
    harness.ack.challenge = String(batch.commands[0].ack_challenge);
    harness.ack.status = "sent";
    harness.ack.challengeIssuedAt = new Date();
    const restartAck = {
      version: 1 as const, commandId: "restart-command", nodeId: "node-a",
      status: "done" as const, sequence: 1, timestamp: Date.now(),
      challenge: harness.ack.challenge, result: { message: "restart queued" },
    };
    const restartHmac = createHmac("sha256", "node-a-secret")
      .update(canonicalHccAck(restartAck)).digest("hex");
    const ackResponse = await fetch(`${baseUrl}/hcc/command-ack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...restartAck, hmac: restartHmac }),
    });
    expect(ackResponse.status).toBe(200);

    const immediatePoll = await fetch(pollUrl);
    expect((await immediatePoll.json()).commands).toHaveLength(0);
    harness.dbNow += 5 * 60_000 + 1;
    const recoveredPoll = await fetch(pollUrl);
    const recovered = await recoveredPoll.json() as { commands: Array<Record<string, unknown>> };
    expect(recovered.commands.map(command => command.id)).toEqual(["ping-command"]);
    expect(harness.pollCommands.find(command => command.id === "restart-command")?.status).toBe("acked");
  });

  it("does not interpret a server response as arbitrary host shell and withholds restart until ACK succeeds", () => {
    const poller = readFileSync(resolve(process.cwd(), "../../scripts/offline/hcc-poll.sh"), "utf8");
    expect(poller).toContain('case "$cmd_type" in');
    expect(poller).toContain("if ! ack_command");
    expect(poller).toContain("retry_pending_acks");
    expect(poller).toContain("write_started_record");
    expect(poller).toContain("if ! execute_command");
    expect(poller).toContain("Restart withheld because the Hub did not accept the signed ACK");
    expect(poller).toContain("restart_issued=true");
    expect(poller).toContain('exec "$0"');
    expect(poller).not.toMatch(/\beval\b/);
    expect(poller).not.toContain("bash -c");
    expect(poller).not.toContain("sh -c");
  });

  it("rejects ACK body tampering, wrong challenges, and cross-node acknowledgements", async () => {
    const makeAck = (overrides: Partial<{
      commandId: string;
      nodeId: string;
      status: "done" | "failed";
      sequence: number;
      timestamp: number;
      challenge: string;
      result: unknown;
    }> = {}) => ({
      version: 1 as const,
      commandId: "cmd-1",
      nodeId: "node-a",
      status: "done" as const,
      sequence: 1,
      timestamp: Date.now(),
      challenge: harness.ack.challenge,
      result: { message: "ok" },
      ...overrides,
    });
    const signedBody = (ack: ReturnType<typeof makeAck>) => ({
      ...ack,
      hmac: createHmac("sha256", ack.nodeId === "node-a" ? "node-a-secret" : `${ack.nodeId}-secret`)
        .update(canonicalHccAck(ack))
        .digest("hex"),
    });
    const postAck = (body: Record<string, unknown>) => fetch(`${baseUrl}/hcc/command-ack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const tampered: Record<string, unknown> = { ...signedBody(makeAck()), status: "failed" };
    const tamperResponse = await postAck(tampered);
    expect(tamperResponse.status).toBe(403);

    const wrongChallenge = signedBody(makeAck({ challenge: "b".repeat(64) }));
    const challengeResponse = await postAck(wrongChallenge);
    expect(challengeResponse.status, await challengeResponse.clone().text()).toBe(404);

    const foreignNodeAck = signedBody(makeAck({ nodeId: "node-b" }));
    const foreignNodeResponse = await postAck(foreignNodeAck);
    expect(foreignNodeResponse.status).toBe(404);
  });

  it("accepts one fresh signed ACK and rejects a replayed sequence for the next command", async () => {
    const postSignedAck = (commandId: string, challenge: string, sequence: number) => {
      const ack = {
        version: 1 as const,
        commandId,
        nodeId: "node-a",
        status: "done" as const,
        sequence,
        timestamp: Date.now(),
        challenge,
        result: { completed: true },
      };
      const hmac = createHmac("sha256", "node-a-secret").update(canonicalHccAck(ack)).digest("hex");
      return fetch(`${baseUrl}/hcc/command-ack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...ack, hmac }),
      });
    };

    const accepted = await postSignedAck("cmd-1", harness.ack.challenge, 1);
    expect(accepted.status, await accepted.clone().text()).toBe(200);
    expect((await accepted.json()).status).toBe("acked");
    expect(harness.ack.lastSequence).toBe(1);

    harness.ack.commandId = "cmd-2";
    harness.ack.challenge = "c".repeat(64);
    harness.ack.status = "sent";
    harness.ack.challengeIssuedAt = new Date();
    harness.ack.ackBodyHash = null;
    harness.ack.ackSequence = null;
    const replayed = await postSignedAck("cmd-2", harness.ack.challenge, 1);
    expect(replayed.status).toBe(409);
    expect(await replayed.json()).toEqual(expect.objectContaining({ error: "ack_sequence_replayed_or_out_of_order" }));
  });

  it("makes an exact accepted ACK retry idempotent after a lost reply", async () => {
    const ack = {
      version: 1 as const,
      commandId: "cmd-1",
      nodeId: "node-a",
      status: "done" as const,
      sequence: 1,
      timestamp: Date.now(),
      challenge: harness.ack.challenge,
      result: { completed: true },
    };
    const body = {
      ...ack,
      hmac: createHmac("sha256", "node-a-secret").update(canonicalHccAck(ack)).digest("hex"),
    };
    const post = () => fetch(`${baseUrl}/hcc/command-ack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const accepted = await post();
    expect(accepted.status).toBe(200);
    const acceptedBody = await accepted.json();
    expect(harness.ack.status).toBe("acked");
    expect(harness.ack.lastSequence).toBe(1);

    // The first response is treated as lost. Even after the signed timestamp
    // window expires, the identical body returns its stored receipt only.
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 6 * 60_000);
    let retryBody: unknown;
    try {
      const retry = await post();
      expect(retry.status).toBe(200);
      retryBody = await retry.json();
    } finally {
      nowSpy.mockRestore();
    }
    expect(retryBody).toEqual(expect.objectContaining({
      ok: true,
      commandId: "cmd-1",
      sequence: 1,
      crtaCr: acceptedBody.crtaCr,
      idempotent: true,
    }));
    expect(harness.ack.lastSequence).toBe(1);

    const changedAck = { ...ack, result: { completed: false } };
    const changedBody = {
      ...changedAck,
      hmac: createHmac("sha256", "node-a-secret")
        .update(canonicalHccAck(changedAck))
        .digest("hex"),
    };
    const changedRetry = await fetch(`${baseUrl}/hcc/command-ack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changedBody),
    });
    expect(changedRetry.status).toBe(409);
    expect(await changedRetry.json()).toEqual(expect.objectContaining({
      error: "command_already_acknowledged_with_different_receipt",
    }));
    expect(harness.ack.lastSequence).toBe(1);
  });

  it("rejects an expired challenge, then accepts the renewed delivery challenge", async () => {
    harness.ack.commandId = "workspace-a-command";
    harness.ack.challengeIssuedAt = new Date(Date.now() - 5 * 60_000 - 1);
    const oldAck = {
      version: 1 as const,
      commandId: harness.ack.commandId,
      nodeId: "node-a",
      status: "done" as const,
      sequence: 1,
      timestamp: Date.now(),
      challenge: harness.ack.challenge,
      result: { completed: true },
    };
    const sign = (ack: typeof oldAck) => ({
      ...ack,
      hmac: createHmac("sha256", "node-a-secret").update(canonicalHccAck(ack)).digest("hex"),
    });
    const post = (body: Record<string, unknown>) => fetch(`${baseUrl}/hcc/command-ack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const expired = await post(sign(oldAck));
    expect(expired.status).toBe(409);
    expect(await expired.json()).toEqual(expect.objectContaining({ error: "ack_challenge_expired" }));

    const queued = harness.pollCommands[0];
    queued.status = "sent";
    queued.delivery_lease_until = new Date(harness.dbNow - 1);
    const window = Math.floor(Date.now() / 300_000);
    const pollHmac = createHmac("sha256", "node-a-secret")
      .update(`hcc:node-a:${window}`)
      .digest("hex");
    const renewedPoll = await fetch(`${baseUrl}/hcc/commands?nodeId=node-a&hmac=${pollHmac}`);
    const renewed = await renewedPoll.json() as { commands: Array<Record<string, unknown>> };
    expect(renewed.commands).toHaveLength(1);
    const freshChallenge = String(renewed.commands[0].ack_challenge);
    expect(freshChallenge).not.toBe(harness.ack.challenge);

    harness.ack.challenge = freshChallenge;
    harness.ack.challengeIssuedAt = new Date();
    harness.ack.status = "sent";
    const freshAck = { ...oldAck, challenge: freshChallenge };
    const accepted = await post(sign(freshAck));
    expect(accepted.status).toBe(200);
  });
});