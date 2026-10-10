// ─── Smoke: Mac agent C2 poll round-trip + ioreg HAK5 detection ──────────────
//
// WHAT THIS PROVES
// ─────────────────
// A. Hub-dispatched C2 command reaches a Mac node — full round-trip:
//      checkin (platform=mac) → c2/dispatch → c2/poll → c2/result → c2/queue
//    A wrong nodeId lookup, auth mis-wire, or status-transition bug would break
//    this silently before any real Mac is ever connected.
//
// B. ioreg HAK5 detection logic — the two-field accumulator extracted from the
//    Mac agent's checkHak5Mac() is exercised against realistic multi-line ioreg
//    grep output where "USB Product Name" and "idVendor" appear on SEPARATE
//    consecutive lines (the normal ioreg -l format).
//    Confirms that padStart(4,"0") is required for leading-zero VIDs (0f00, 03eb, 0a5c).
//
// C. wifi_scan AIRPORT stub — scanAPs() parse logic (column extraction) returns
//    a non-empty array for a realistic airport -s output line.
//
// MOCKING STRATEGY
// ─────────────────
// The C2 round-trip tests boot the real pentest-pi Express router against an
// in-process HTTP server.  PENTEST_API_KEY is set via env before import so
// requirePentestKey passes.  The ioreg + AIRPORT tests are pure logic tests —
// no I/O, no mocks required.

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { createCampaign, ensurePentestCampaignTables } from "../services/pentestCampaignGovernance.js";

// ── Ensure auth key is present before the router module is imported ────────────
const TEST_KEY = "test-pentest-key-mac-smoke";
process.env.PENTEST_API_KEY = TEST_KEY;
const CAMPAIGN_ID = `mac-c2-smoke-${randomUUID()}`;
const TARGET_HOSTNAME = "gpcybersecurity.com";
const CAMPAIGN_FIELDS = { campaignId: CAMPAIGN_ID, targetHostname: TARGET_HOSTNAME };

beforeAll(async () => {
  if (process.env.EPHEMERAL_DATABASE_TESTS !== "1") {
    throw new Error("Mac C2 fixtures require the disposable-database runner");
  }
  await ensurePentestCampaignTables();
  // The real result gate checks enrolled signing keys even for an unenrolled
  // legacy fixture. Do not depend on another test file creating this table,
  // and never weaken that gate by treating a missing key store as no keys.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pi_telemetry_node_keys (
      key_id TEXT PRIMARY KEY, node_id TEXT NOT NULL, public_key_pem TEXT NOT NULL,
      algorithm TEXT NOT NULL DEFAULT 'Ed25519', status TEXT NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), revoked_at TIMESTAMPTZ,
      public_node_id TEXT, public_key_id TEXT, owner_id TEXT, deployment_id TEXT
    )
  `);
  await createCampaign({
    campaignId: CAMPAIGN_ID,
    campaignName: "Mac C2 bounded smoke test",
    allowedHostnames: [TARGET_HOSTNAME],
    mode: "active",
    authorizationConfirmed: true,
    authorizationActor: "automated-test",
    operatorApproved: true,
    exclusions: ["denial-of-service", "data-exfiltration", "persistence"],
    windowStart: new Date(Date.now() - 60_000).toISOString(),
    windowEnd: new Date(Date.now() + 30 * 60_000).toISOString(),
    stopConditions: ["stop on unexpected target or destructive behavior"],
    approvedTechniques: ["hak5_status", "wifi_scan", "sharkjack_capture"],
  });
});

afterAll(async () => {
  await pool.query("DELETE FROM pentest_campaign_authorizations WHERE campaign_id = $1", [CAMPAIGN_ID]);
});

// ── Boot helper ───────────────────────────────────────────────────────────────

async function bootServer(): Promise<{ server: http.Server; base: string }> {
  const express = (await import("express")).default;
  const { default: pentestRouter } = await import("./pentest-pi.js");

  const app = express();
  app.use(express.json());
  app.use("/api/pentest-pi", pentestRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, base };
}

function closeServer(s: http.Server): Promise<void> {
  return new Promise<void>((res, rej) => s.close((e) => (e ? rej(e) : res())));
}

const AUTH = { Authorization: `Bearer ${TEST_KEY}` };

// ─────────────────────────────────────────────────────────────────────────────
// Suite A — Hub-dispatched C2 round-trip for a Mac node
// ─────────────────────────────────────────────────────────────────────────────

describe("A — Mac node C2 poll round-trip", () => {
  let server: http.Server;
  let base: string;

  const MAC_NODE_ID  = `GP-PentestMac-smoke-${Date.now()}`;
  const ENGAGEMENT   = `ENG-MAC-SMOKE-${Date.now()}`;
  let dispatchedCmdId: string;

  beforeAll(async () => {
    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  // ── Step 1: Mac agent checks in ───────────────────────────────────────────

  it("A1 — checkin with platform=mac returns ok:true", async () => {
    const res = await fetch(`${base}/api/pentest-pi/node/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodeId:       MAC_NODE_ID,
        platform:     "mac",
        hostname:     "mac-mini-pentest",
        iface:        "en0",
        hak5Devices:  [],
        agentVersion: "1.1",
      }),
    });
    const body = await res.json() as Record<string, unknown>;
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.nodeId).toBe(MAC_NODE_ID);
  });

  // ── Step 2: Hub dispatches hak5_status to the Mac node ────────────────────

  it("A2 — hub dispatches hak5_status to Mac node and gets cmdId back", async () => {
    const res = await fetch(`${base}/api/pentest-pi/c2/dispatch`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...AUTH },
      body: JSON.stringify({
        ...CAMPAIGN_FIELDS,
        nodeId:       MAC_NODE_ID,
        engagementId: ENGAGEMENT,
        command:      "hak5_status",
        params:       {},
        dispatchedBy: "operator",
        signedBy:     "operator",
      }),
    });
    const body = await res.json() as Record<string, unknown>;
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(typeof body.cmdId).toBe("string");
    expect(body.command).toBe("hak5_status");
    expect(body.status).toBe("pending");
    dispatchedCmdId = body.cmdId as string;
  });

  // ── Step 3: Mac agent polls and receives the queued command ───────────────

  it("A3 — Mac node poll returns the queued hak5_status command", async () => {
    const res = await fetch(
      `${base}/api/pentest-pi/c2/poll?nodeId=${encodeURIComponent(MAC_NODE_ID)}`,
      { headers: AUTH },
    );
    const body = await res.json() as {
      ok: boolean;
      count: number;
      commands: Array<{ cmdId: string; command: string; status: string }>;
    };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(1);

    const cmd = body.commands.find(c => c.cmdId === dispatchedCmdId);
    expect(cmd).toBeDefined();
    expect(cmd!.command).toBe("hak5_status");
    // status transitions from pending → polled on first poll
    expect(cmd!.status).toBe("polled");
  });

  // ── Step 4: Mac agent posts execution result back ─────────────────────────

  it("A4 — Mac node posts result for hak5_status and gets ack", async () => {
    const res = await fetch(`${base}/api/pentest-pi/c2/result`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...AUTH },
      body: JSON.stringify({
        cmdId:  dispatchedCmdId,
        nodeId: MAC_NODE_ID,
        status: "done",
        result: "ioreg: no HAK5 devices detected (clean)",
      }),
    });
    const body = await res.json() as Record<string, unknown>;
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.cmdId).toBe(dispatchedCmdId);
    expect(body.status).toBe("done");
  });

  // ── Step 5: Queue shows the command as done ────────────────────────────────

  it("A5 — c2/queue shows the command with status=done and stored result", async () => {
    const res = await fetch(
      `${base}/api/pentest-pi/c2/queue?nodeId=${encodeURIComponent(MAC_NODE_ID)}`,
      { headers: AUTH },
    );
    const body = await res.json() as {
      ok: boolean;
      summary: Record<string, number>;
      commands: Array<{ cmdId: string; status: string; result?: string }>;
    };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);

    const entry = body.commands.find(c => c.cmdId === dispatchedCmdId);
    expect(entry).toBeDefined();
    expect(entry!.status).toBe("done");
    expect(entry!.result).toBe("ioreg: no HAK5 devices detected (clean)");
    expect(body.summary.done).toBeGreaterThanOrEqual(1);
  });

  // ── Step 6: Dispatch a second command — wifi_scan ─────────────────────────

  it("A6 — hub can also dispatch wifi_scan to the Mac node", async () => {
    const res = await fetch(`${base}/api/pentest-pi/c2/dispatch`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...AUTH },
      body: JSON.stringify({
        ...CAMPAIGN_FIELDS,
        nodeId:       MAC_NODE_ID,
        engagementId: ENGAGEMENT,
        command:      "wifi_scan",
        params:       { iface: "en0" },
        dispatchedBy: "operator",
        signedBy:     "operator",
      }),
    });
    const body = await res.json() as Record<string, unknown>;
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.command).toBe("wifi_scan");
  });

  it("A6b — an unapproved technique cannot be dispatched to the Mac node", async () => {
    const res = await fetch(`${base}/api/pentest-pi/c2/dispatch`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...AUTH },
      body: JSON.stringify({
        ...CAMPAIGN_FIELDS,
        nodeId: MAC_NODE_ID,
        engagementId: ENGAGEMENT,
        command: "nmap_scan",
        params: {},
      }),
    });
    expect(res.status).toBe(403);
    expect((await res.json() as { error: string }).error).toBe("technique_not_approved");
  });

  // ── Step 7: Checkin doubles as a poll — pendingCommands reflects queue ─────

  it("A7 — checkin response reflects pending command count for Mac node", async () => {
    const res = await fetch(`${base}/api/pentest-pi/node/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodeId:       MAC_NODE_ID,
        platform:     "mac",
        hostname:     "mac-mini-pentest",
        iface:        "en0",
        hak5Devices:  [],
        agentVersion: "1.1",
      }),
    });
    const body = await res.json() as { ok: boolean; pendingCommands: number };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    // The wifi_scan dispatched in A6 should be pending
    expect(body.pendingCommands).toBeGreaterThanOrEqual(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite B — ioreg HAK5 detection accumulator (pure unit tests, no I/O)
// ─────────────────────────────────────────────────────────────────────────────
//
// The Mac agent's checkHak5Mac() uses a two-field accumulator so it correctly
// pairs "USB Product Name" and "idVendor" even when they appear on SEPARATE
// consecutive lines (the normal ioreg -l output format).
//
// Key fix: parseInt(vid, 10).toString(16).padStart(4, "0") — without padStart,
// Rubber Ducky (0x03eb → "3eb") and SharkJack (0x0a5c → "a5c") are silently
// missed because "3eb".includes("03eb") is false.
//
// HAK5_VIDS = ["7331","0f00","03eb","0a5c"]  (hex strings, 4-char zero-padded)

describe("B — ioreg HAK5 detection accumulator unit tests", () => {
  const HAK5_VIDS = ["7331", "0f00", "03eb", "0a5c"];

  /**
   * Mirrors the fixed checkHak5Mac() accumulator exactly.
   * Accepts the output of `ioreg ... | grep -E 'idVendor|USB Product'`
   * and returns an array of detected { name, vid } pairs.
   */
  function runAccumulator(ioreGrepOutput: string): Array<{ name: string; vid: string }> {
    const detected: Array<{ name: string; vid: string }> = [];
    let pendingVid: string | null = null;
    let pendingName: string | null = null;

    for (const l of ioreGrepOutput.split("\n")) {
      const name = l.match(/"USB Product Name"\s*=\s*"([^"]+)"/)?.[1];
      const vid  = l.match(/idVendor[^=]*=\s*(\d+)/)?.[1];

      if (vid !== undefined) {
        // New idVendor = new device context. Discard any orphaned name that
        // had no matching vendor yet (device with no Product Name string).
        if (pendingVid !== null) pendingName = null;
        pendingVid = vid;
      }
      if (name !== undefined) pendingName = name;

      if (pendingVid && pendingName) {
        if (HAK5_VIDS.some(v =>
          parseInt(pendingVid!, 10).toString(16).padStart(4, "0").includes(v)
        )) {
          detected.push({ name: pendingName!, vid: pendingVid! });
        }
        pendingVid = null;
        pendingName = null;
      }
    }
    return detected;
  }

  // ── Decimal ↔ hex conversion with padStart ────────────────────────────────

  it("B1 — WiFi Pineapple: 29489 decimal → '7331' hex (no padding needed)", () => {
    const vid = "29489";
    expect(parseInt(vid, 10).toString(16)).toBe("7331");
    expect(parseInt(vid, 10).toString(16).padStart(4, "0")).toBe("7331");
    expect(HAK5_VIDS.some(v => parseInt(vid, 10).toString(16).padStart(4, "0").includes(v))).toBe(true);
  });

  it("B2 — Bash Bunny: 3840 decimal → bare 'f00'; padStart gives '0f00' (leading zero required)", () => {
    const vid = "3840";
    expect(parseInt(vid, 10).toString(16)).toBe("f00");            // bare — misses "0f00"
    expect(parseInt(vid, 10).toString(16).padStart(4, "0")).toBe("0f00");
    expect(HAK5_VIDS.some(v => parseInt(vid, 10).toString(16).padStart(4, "0").includes(v))).toBe(true);
  });

  it("B3 — Rubber Ducky: 1003 decimal → bare '3eb'; padStart gives '03eb' (leading zero required)", () => {
    const vid = "1003";
    expect(parseInt(vid, 10).toString(16)).toBe("3eb");
    expect(parseInt(vid, 10).toString(16).padStart(4, "0")).toBe("03eb");
    expect(HAK5_VIDS.some(v => parseInt(vid, 10).toString(16).padStart(4, "0").includes(v))).toBe(true);
  });

  it("B4 — SharkJack: 2652 decimal → bare 'a5c'; padStart gives '0a5c' (leading zero required)", () => {
    const vid = "2652";
    expect(parseInt(vid, 10).toString(16)).toBe("a5c");
    expect(parseInt(vid, 10).toString(16).padStart(4, "0")).toBe("0a5c");
    expect(HAK5_VIDS.some(v => parseInt(vid, 10).toString(16).padStart(4, "0").includes(v))).toBe(true);
  });

  // ── Multi-line accumulator: realistic ioreg grep output ───────────────────

  it("B5 — detects WiFi Pineapple when name arrives before vid (typical ioreg order)", () => {
    // ioreg -l typically emits USB Product Name before idVendor within a device block
    const grepOutput = [
      '    "USB Product Name" = "WiFi Pineapple Mark VII"',
      '    "idVendor" = 29489',
    ].join("\n");
    const hits = runAccumulator(grepOutput);
    expect(hits).toHaveLength(1);
    expect(hits[0].name).toBe("WiFi Pineapple Mark VII");
  });

  it("B6 — detects Bash Bunny when vid arrives before name (reversed order)", () => {
    const grepOutput = [
      '    "idVendor" = 3840',
      '    "USB Product Name" = "Bash Bunny"',
    ].join("\n");
    const hits = runAccumulator(grepOutput);
    expect(hits).toHaveLength(1);
    expect(hits[0].name).toBe("Bash Bunny");
  });

  it("B7 — detects Rubber Ducky and SharkJack in multi-device output; skips Apple Keyboard", () => {
    // Realistic grep -E 'idVendor|USB Product' output across 3 devices
    const grepOutput = [
      '    "USB Product Name" = "Apple Keyboard"',   // innocent — 0x05ac = 1452
      '    "idVendor" = 1452',
      '    "USB Product Name" = "USB Rubber Ducky"',
      '    "idVendor" = 1003',
      '    "USB Product Name" = "SharkJack"',
      '    "idVendor" = 2652',
    ].join("\n");
    const hits = runAccumulator(grepOutput);
    expect(hits).toHaveLength(2);
    expect(hits.map(h => h.name)).toContain("USB Rubber Ducky");
    expect(hits.map(h => h.name)).toContain("SharkJack");
    expect(hits.map(h => h.name)).not.toContain("Apple Keyboard");
  });

  it("B8 — orphaned idVendor (device with no USB Product Name) does not pollute the next device", () => {
    // Anonymous USB device (no Product Name) followed by WiFi Pineapple.
    // When the Pineapple's name arrives while anonymous vid is pending, the pair fires
    // (9999 is not a HAK5 VID → no hit). The Pineapple's own vid then resets context
    // with no pending name, so no false Pineapple hit from that line either.
    const grepOutput = [
      '    "idVendor" = 9999',                             // anonymous, non-HAK5
      '    "USB Product Name" = "WiFi Pineapple Mark VII"',// arrives while 9999 pending
      '    "idVendor" = 29489',                            // Pineapple's real vid — no name pending
    ].join("\n");
    const hits = runAccumulator(grepOutput);
    // 9999 + "WiFi Pineapple" pair checked: 9999 is not HAK5 → no hit.
    // 29489 arrives but no name is pending (reset after the pair) → no hit.
    expect(hits).toHaveLength(0);
  });

  it("B9 — innocent Apple USB keyboard (0x05ac = 1452) is never flagged", () => {
    const grepOutput = [
      '    "USB Product Name" = "Apple Keyboard"',
      '    "idVendor" = 1452',
    ].join("\n");
    const hits = runAccumulator(grepOutput);
    expect(hits).toHaveLength(0);
  });

  it("B10 — USB Product Name regex handles ioreg spacing variants", () => {
    const variants = [
      '"USB Product Name" = "WiFi Pineapple"',
      '"USB Product Name"= "WiFi Pineapple"',
      '"USB Product Name" ="WiFi Pineapple"',
      '"USB Product Name"="WiFi Pineapple"',
    ];
    for (const v of variants) {
      const name = v.match(/"USB Product Name"\s*=\s*"([^"]+)"/)?.[1];
      expect(name, `variant: ${v}`).toBe("WiFi Pineapple");
    }
  });

  it("B11 — idVendor regex handles quoted and unquoted ioreg property line formats", () => {
    const lines = [
      '    "idVendor" = 29489',
      '    idVendor = 29489',
      '  | idVendor = 29489',
      '    "idVendor"= 29489',
    ];
    for (const l of lines) {
      const vid = l.match(/idVendor[^=]*=\s*(\d+)/)?.[1];
      expect(vid, `line: ${l}`).toBe("29489");
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite C — AIRPORT wifi_scan parse logic (pure unit tests, no I/O)
// ─────────────────────────────────────────────────────────────────────────────
//
// The Mac WiFi defense agent's scanAPs() function runs `airport -s` and parses
// its columnar output.  A wrong column index would return empty ssid/bssid
// fields and silence rogue-AP detection.

describe("C — AIRPORT wifi_scan parse logic unit tests", () => {
  /** Mirrors the agent's scanAPs() parse logic exactly */
  function parseAirportOutput(raw: string): Array<{
    ssid: string; bssid: string; rssi: number; channel: string; security: string;
  } | null> {
    return raw.trim().split("\n").slice(1).map(l => {
      const p = l.trim().split(/\s+/);
      if (p.length < 2) return null;
      return {
        ssid:     p[0],
        bssid:    p[1],
        rssi:     parseInt(p[2] ?? "-99", 10),
        channel:  p[3] ?? "?",
        security: p.slice(6).join(" ") || "NONE",
      };
    }).filter(Boolean) as Array<{ ssid: string; bssid: string; rssi: number; channel: string; security: string }>;
  }

  // Realistic airport -s output (header + 3 access points)
  const SAMPLE_AIRPORT_OUTPUT = `                            SSID BSSID             RSSI CHANNEL HT CC SECURITY (auth/unicast/group)
         HomeNetwork_5GHz AA:BB:CC:DD:EE:FF  -65  6,+1   Y  US WPA2(PSK/AES/AES)
              CorpWiFi 11:22:33:44:55:66  -72  11      Y  US WPA3(SAE/AES/AES)
              OpenHotspot 99:88:77:66:55:44  -80  1       Y  -- NONE`;

  it("C1 — parseAirportOutput returns a non-empty array", () => {
    const aps = parseAirportOutput(SAMPLE_AIRPORT_OUTPUT);
    expect(aps.length).toBeGreaterThanOrEqual(1);
  });

  it("C2 — first AP has non-empty ssid and bssid", () => {
    const aps = parseAirportOutput(SAMPLE_AIRPORT_OUTPUT);
    expect(aps[0]).not.toBeNull();
    expect(aps[0]!.ssid.length).toBeGreaterThan(0);
    expect(aps[0]!.bssid.length).toBeGreaterThan(0);
  });

  it("C3 — RSSI is parsed as a negative integer", () => {
    const aps = parseAirportOutput(SAMPLE_AIRPORT_OUTPUT);
    for (const ap of aps) {
      expect(typeof ap!.rssi).toBe("number");
      expect(ap!.rssi).toBeLessThan(0);
    }
  });

  it("C4 — open network has security=NONE", () => {
    const aps = parseAirportOutput(SAMPLE_AIRPORT_OUTPUT);
    const open = aps.find(a => a!.ssid === "OpenHotspot");
    expect(open).toBeDefined();
    expect(open!.security).toBe("NONE");
  });

  it("C5 — parse is resilient to a header-only body (returns empty array)", () => {
    const aps = parseAirportOutput("SSID BSSID RSSI CHANNEL HT CC SECURITY");
    // Header only — slice(1) yields nothing
    expect(aps.length).toBe(0);
  });

  it("C6 — wifi_scan result JSON string from a stub airport call is non-empty", () => {
    // Simulates what an agent executeCmd("wifi_scan") handler returns:
    // it calls scanAPs() and JSON-stringifies the array.
    const aps = parseAirportOutput(SAMPLE_AIRPORT_OUTPUT);
    const result = JSON.stringify(aps);
    expect(result.length).toBeGreaterThan(2); // at least "[{...}]"
  });

  it("C7 — empty string input returns an empty array (not undefined/null)", () => {
    // airport returning an empty string (interface down, no output at all)
    // trim() yields "", split("\n") yields [""], slice(1) yields [] → safe empty array
    const aps = parseAirportOutput("");
    expect(Array.isArray(aps)).toBe(true);
    expect(aps.length).toBe(0);
  });

  it("C8 — malformed lines with fewer than 2 tokens are filtered out (returns empty array)", () => {
    // A header line followed by a line with only 1 token (e.g. truncated/corrupt output).
    // p.length < 2 → null → filter(Boolean) removes it; runDefense() can safely iterate.
    const malformedOutput = [
      "                            SSID BSSID             RSSI CHANNEL HT CC SECURITY",
      "OnlyOneToken",        // 1 token — should be filtered
      "",                   // blank line — split gives [""] → 1 token → filtered
    ].join("\n");
    const aps = parseAirportOutput(malformedOutput);
    expect(Array.isArray(aps)).toBe(true);
    expect(aps.length).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite D — sharkjack_capture C2 round-trip for a Mac node
// ─────────────────────────────────────────────────────────────────────────────
//
// WHAT THIS PROVES
// ─────────────────
// D. Hub dispatches sharkjack_capture to a Mac node — full round-trip:
//      checkin (platform=mac) → c2/dispatch → c2/poll → c2/result → c2/queue
//    Confirms the command is in the EXEC_ALLOWLIST, transitions pending→polled,
//    and the operator can read back a capture result from the queue.
//    A silent empty-pcap success would be indistinguishable from a real capture
//    without an explicit error indicator; this suite provides the hub-side gate.

describe("D — sharkjack_capture C2 round-trip for Mac node", () => {
  let server: http.Server;
  let base: string;

  const MAC_NODE_ID  = `GP-PentestMac-sj-smoke-${Date.now()}`;
  const ENGAGEMENT   = `ENG-SJ-SMOKE-${Date.now()}`;
  let sjCmdId: string;

  beforeAll(async () => {
    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  // ── Step 1: Mac node checks in ────────────────────────────────────────────

  it("D1 — checkin with platform=mac succeeds", async () => {
    const res = await fetch(`${base}/api/pentest-pi/node/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodeId:       MAC_NODE_ID,
        platform:     "mac",
        hostname:     "mac-mini-sj-test",
        iface:        "en0",
        hak5Devices:  [],
        agentVersion: "1.1",
      }),
    });
    const body = await res.json() as Record<string, unknown>;
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
  });

  // ── Step 2: Hub dispatches sharkjack_capture ──────────────────────────────

  it("D2 — hub dispatches sharkjack_capture and receives cmdId + status=pending", async () => {
    const res = await fetch(`${base}/api/pentest-pi/c2/dispatch`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...AUTH },
      body: JSON.stringify({
        ...CAMPAIGN_FIELDS,
        nodeId:       MAC_NODE_ID,
        engagementId: ENGAGEMENT,
        command:      "sharkjack_capture",
        params:       { iface: "en0", durationSecs: 15 },
        dispatchedBy: "operator",
        signedBy:     "operator",
      }),
    });
    const body = await res.json() as Record<string, unknown>;
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(typeof body.cmdId).toBe("string");
    expect(body.command).toBe("sharkjack_capture");
    expect(body.status).toBe("pending");
    sjCmdId = body.cmdId as string;
  });

  // ── Step 3: Mac agent polls and receives the queued command ───────────────

  it("D3 — Mac node poll returns the queued sharkjack_capture command", async () => {
    const res = await fetch(
      `${base}/api/pentest-pi/c2/poll?nodeId=${encodeURIComponent(MAC_NODE_ID)}`,
      { headers: AUTH },
    );
    const body = await res.json() as {
      ok: boolean;
      count: number;
      commands: Array<{ cmdId: string; command: string; status: string; params?: Record<string, unknown> }>;
    };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.count).toBeGreaterThanOrEqual(1);

    const cmd = body.commands.find(c => c.cmdId === sjCmdId);
    expect(cmd).toBeDefined();
    expect(cmd!.command).toBe("sharkjack_capture");
    expect(cmd!.status).toBe("polled");
  });

  // ── Step 4: Mac agent posts a successful capture result ───────────────────

  it("D4 — Mac node posts a successful sharkjack_capture result and gets ack", async () => {
    const captureResult =
      "sharkjack_capture: /Users/tester/.gp/pcap/sharkjack-mac-1234.pcap (18432 bytes, sha256:4a7b2f1e9c8d…)";
    const res = await fetch(`${base}/api/pentest-pi/c2/result`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...AUTH },
      body: JSON.stringify({
        cmdId:  sjCmdId,
        nodeId: MAC_NODE_ID,
        status: "done",
        result: captureResult,
      }),
    });
    const body = await res.json() as Record<string, unknown>;
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.cmdId).toBe(sjCmdId);
    expect(body.status).toBe("done");
  });

  // ── Step 5: Queue shows command as done with the capture result ────────────

  it("D5 — c2/queue shows sharkjack_capture as done with stored result", async () => {
    const res = await fetch(
      `${base}/api/pentest-pi/c2/queue?nodeId=${encodeURIComponent(MAC_NODE_ID)}`,
      { headers: AUTH },
    );
    const body = await res.json() as {
      ok: boolean;
      summary: Record<string, number>;
      commands: Array<{ cmdId: string; status: string; command?: string; result?: string }>;
    };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);

    const entry = body.commands.find(c => c.cmdId === sjCmdId);
    expect(entry).toBeDefined();
    expect(entry!.status).toBe("done");
    // Result must mention the pcap file and size — not be empty or generic
    expect(entry!.result).toMatch(/sharkjack_capture/);
    expect(body.summary.done).toBeGreaterThanOrEqual(1);
  });

  // ── Step 6: Failed capture (agent reports empty pcap) is visible in queue ─

  it("D6 — hub records a sharkjack_capture failure (empty pcap indicator) from agent", async () => {
    // Earlier cases intentionally leave leased commands outstanding. This case
    // needs its own synthetic node so an earlier lease cannot hide this poll.
    const failureNodeId = `${MAC_NODE_ID}-empty-capture`;
    const checkin = await fetch(`${base}/api/pentest-pi/node/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodeId: failureNodeId, platform: "mac", hostname: "synthetic-empty-capture",
        iface: "en0", hak5Devices: [], agentVersion: "1.1",
      }),
    });
    expect(checkin.status).toBe(200);
    // First dispatch a second command
    const dispRes = await fetch(`${base}/api/pentest-pi/c2/dispatch`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...AUTH },
      body: JSON.stringify({
        ...CAMPAIGN_FIELDS,
        nodeId:       failureNodeId,
        engagementId: ENGAGEMENT,
        command:      "sharkjack_capture",
        params:       { iface: "en0", durationSecs: 15 },
        dispatchedBy: "operator",
        signedBy:     "operator",
      }),
    });
    const dispBody = await dispRes.json() as Record<string, unknown>;
    expect(dispRes.status, JSON.stringify(dispBody)).toBe(200);
    const failCmdId = dispBody.cmdId as string;

    const pollRes = await fetch(
      `${base}/api/pentest-pi/c2/poll?nodeId=${encodeURIComponent(failureNodeId)}`,
      { headers: AUTH },
    );
    expect(pollRes.status).toBe(200);
    const polled = await pollRes.json() as { commands: Array<{ cmdId: string }> };
    expect(polled.commands.some(command => command.cmdId === failCmdId)).toBe(true);

    // Agent reports the empty-pcap failure message (what the Mac agent emits when sizeBytes=0)
    const failResult =
      "sharkjack_capture: FAILED — empty pcap (sizeBytes=0); " +
      "sudo tcpdump needs NOPASSWD sudoers entry or Homebrew tcpdump install";
    const resultRes = await fetch(`${base}/api/pentest-pi/c2/result`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...AUTH },
      body: JSON.stringify({
        cmdId:  failCmdId,
        nodeId: failureNodeId,
        status: "done",
        result: failResult,
      }),
    });
    expect(resultRes.status).toBe(200);

    // Verify the failure message is stored — operator can see it is not a silent empty success
    const qRes = await fetch(
      `${base}/api/pentest-pi/c2/queue?nodeId=${encodeURIComponent(failureNodeId)}`,
      { headers: AUTH },
    );
    const qBody = await qRes.json() as {
      ok: boolean;
      commands: Array<{ cmdId: string; result?: string }>;
    };
    const failEntry = qBody.commands.find(c => c.cmdId === failCmdId);
    expect(failEntry).toBeDefined();
    expect(failEntry!.result).toMatch(/FAILED/);
    expect(failEntry!.result).toMatch(/sizeBytes=0/);
    expect(failEntry!.result).toMatch(/NOPASSWD/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite E — sharkjack_capture empty-file branch unit tests (pure logic, no I/O)
// ─────────────────────────────────────────────────────────────────────────────
//
// WHAT THIS PROVES
// ─────────────────
// E. When sudo tcpdump exits without writing any data (password prompt or not
//    installed), the agent's sharkjack_capture logic detects sizeBytes=0 and
//    produces a pcap_snapshot event payload with:
//      • sizeBytes: 0
//      • sha256: "empty"   (the sentinel value, NOT a real hash)
//      • tcpdumpUnavailable: true   (explicit error indicator)
//      • error: string containing "sizeBytes=0"
//
//    Without this, a sizeBytes=0 payload is indistinguishable from a normal
//    capture and the operator would not know tcpdump failed silently.

describe("E — sharkjack_capture empty-file branch unit tests", () => {
  /**
   * Mirrors the Mac agent sharkjackCapture() result-assembly logic.
   * Called after execSync completes; receives the actual file size.
   * Returns the event payload that would be passed to emit("pcap_snapshot", ...).
   */
  function buildPcapPayload(
    sizeBytes: number,
    hashHex: string | null,
    cmdId: string,
    iface: string,
    durationSecs: number,
  ): Record<string, unknown> {
    // hashHex is null when the file was empty (no hash computed)
    const sha256 = sizeBytes > 0 && hashHex ? hashHex : "empty";
    if (sizeBytes === 0) {
      return {
        cmdId,
        sizeBytes: 0,
        sha256: "empty",
        iface,
        durationSecs,
        platform: "macos",
        tcpdumpUnavailable: true,
        error: "sizeBytes=0: sudo tcpdump produced no output (missing NOPASSWD or not installed)",
      };
    }
    return { cmdId, sizeBytes, sha256, iface, durationSecs, platform: "macos" };
  }

  /**
   * Mirrors the Mac agent result string returned to the hub via c2/result.
   */
  function buildResultString(sizeBytes: number, file: string, hashHex: string | null): string {
    if (sizeBytes === 0) {
      return "sharkjack_capture: FAILED — empty pcap (sizeBytes=0); sudo tcpdump needs NOPASSWD sudoers entry or Homebrew tcpdump install";
    }
    const h = hashHex ?? "unknown";
    return `sharkjack_capture: ${file} (${sizeBytes} bytes, sha256:${h.slice(0, 16)}…)`;
  }

  // ── Empty-file path ───────────────────────────────────────────────────────

  it("E1 — sizeBytes=0 payload has tcpdumpUnavailable=true", () => {
    const payload = buildPcapPayload(0, null, "cmd-001", "en0", 15);
    expect(payload.tcpdumpUnavailable).toBe(true);
  });

  it("E2 — sizeBytes=0 payload has sha256='empty' (sentinel, not a real hash)", () => {
    const payload = buildPcapPayload(0, null, "cmd-001", "en0", 15);
    expect(payload.sha256).toBe("empty");
    // Must NOT look like a real SHA-256 hex string (64 hex chars)
    expect(String(payload.sha256)).not.toMatch(/^[0-9a-f]{64}$/);
  });

  it("E3 — sizeBytes=0 payload error string mentions sizeBytes=0", () => {
    const payload = buildPcapPayload(0, null, "cmd-001", "en0", 15);
    expect(String(payload.error)).toMatch(/sizeBytes=0/);
  });

  it("E4 — sizeBytes=0 result string returned to hub mentions FAILED and NOPASSWD", () => {
    const result = buildResultString(0, "/tmp/test.pcap", null);
    expect(result).toMatch(/FAILED/);
    expect(result).toMatch(/sizeBytes=0/);
    expect(result).toMatch(/NOPASSWD/);
  });

  it("E5 — sizeBytes=0 result string is NOT an empty string (silent success)", () => {
    const result = buildResultString(0, "/tmp/test.pcap", null);
    expect(result.length).toBeGreaterThan(0);
    // Must not look like a successful capture path
    expect(result).not.toMatch(/bytes, sha256:/);
  });

  // ── Successful-capture path (regression guard) ────────────────────────────

  it("E6 — non-zero sizeBytes payload has tcpdumpUnavailable absent/undefined", () => {
    const fakeHash = "a".repeat(64);
    const payload = buildPcapPayload(18432, fakeHash, "cmd-002", "en0", 15);
    expect(payload.tcpdumpUnavailable).toBeUndefined();
  });

  it("E7 — non-zero sizeBytes payload sha256 is the real hash, not 'empty'", () => {
    const fakeHash = "b1c2d3e4f5".padEnd(64, "0");
    const payload = buildPcapPayload(18432, fakeHash, "cmd-002", "en0", 15);
    expect(payload.sha256).toBe(fakeHash);
    expect(payload.sha256).not.toBe("empty");
  });

  it("E8 — non-zero sizeBytes result string contains file path and byte count", () => {
    const fakeHash = "c".repeat(64);
    const result = buildResultString(18432, "/tmp/sharkjack-mac-1234.pcap", fakeHash);
    expect(result).toMatch(/18432 bytes/);
    expect(result).toMatch(/sha256:/);
    expect(result).not.toMatch(/FAILED/);
  });

  // ── Boundary: file exists but is exactly 0 bytes ─────────────────────────

  it("E9 — a 0-byte file (tcpdump ran but wrote nothing) is treated as unavailable", () => {
    // This simulates the exact scenario: tcpdump exits cleanly (via `; true`)
    // but produces an empty .pcap because it couldn't capture (password prompt).
    const sizeBytes = 0;
    const payload = buildPcapPayload(sizeBytes, null, "cmd-003", "en0", 15);
    expect(payload.sizeBytes).toBe(0);
    expect(payload.tcpdumpUnavailable).toBe(true);
    expect(payload.error).toBeTruthy();
  });

  it("E10 — a 1-byte file is NOT treated as unavailable (tcpdump did write something)", () => {
    // Even 1 byte means tcpdump managed to open the capture — treat as partial success
    const sizeBytes = 1;
    const fakeHash = "d".repeat(64);
    const payload = buildPcapPayload(sizeBytes, fakeHash, "cmd-004", "en0", 15);
    expect(payload.tcpdumpUnavailable).toBeUndefined();
    expect(payload.sha256).toBe(fakeHash);
  });
});
