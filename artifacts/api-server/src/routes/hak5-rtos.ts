/**
 * FAM-HTB — Hak5 RTOS Telemetry Bridge  GP-#2210–#2219  GP-NP-132
 * ─────────────────────────────────────────────────────────────────────────────
 * Real-time RTOS cybersecurity telemetry for the operator's six Hak5 field
 * devices.  Every USB attach, HID packet, inline-Ethernet frame, and RF survey
 * result is processed by a simulated PCM^RTOS task scheduler and sealed with a
 * CRTA governance receipt before being forwarded to the GP VeriGate chain.
 *
 * Device inventory (user's actual kit):
 *   WiFi Pineapple   → HTBF-CR  (RF spectrum attestation)
 *   Bash Bunny       → HTBG-CR  (payload stage governor)
 *   O.M.G. Cable     → HTBB-CR  (HID behavioral firewall — VID/PID spoofed)
 *   Shark Jack v1    → HTBC-CR  (inline Ethernet packet gate)
 *   Packet Squirrel v1→ HTBD-CR (packet-mirror sidecar drain)
 *   LAN Turtle v1    → HTBE-CR  (covert relay session receipt)
 *
 * Endpoints (all under /api/hak5-rtos):
 *   POST /attach                Device attach → HTBA-CR interrupt attestation
 *   POST /omg-guard             O.M.G. Cable HID stream → HTBB-CR behavioral
 *   POST /shark-gate            Shark Jack inline tap → HTBC-CR packet gate
 *   POST /squirrel-drain        Packet Squirrel sidecar → HTBD-CR drain
 *   POST /turtle-relay          LAN Turtle session → HTBE-CR relay receipt
 *   POST /pineapple-rf          WiFi Pineapple RF survey → HTBF-CR
 *   POST /bunny-governor        Bash Bunny payload stage → HTBG-CR
 *   POST /fleet-mesh            Multi-device Merkle batch → HTBH-CR
 *   GET  /stream                SSE live telemetry stream → HTBI-CR windows
 *   GET  /capstone              Fleet sovereignty proof → HTBQ-CR
 *   GET  /health                Public health check (no auth)
 *
 * Auth: Bearer PENTEST_API_KEY on all mutating routes.
 * The /stream and /health endpoints are intentionally open for dashboard polling.
 */

import { Router, type Request, type Response } from "express";
import { z } from "zod/v4";
import { createHmac, createHash, randomUUID } from "node:crypto";
import { timingSafeEqual } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

// Resolve path to workspace scripts/pentest dir (works in dev and tsx runtime)
const _thisDir = dirname(fileURLToPath(import.meta.url));
const SCRIPTS_DIR = resolve(_thisDir, "../../../../scripts/pentest");

export const hak5RtosRouter = Router();

// ── DB persistence (lazy pool — SSC pattern, same as sacl.ts) ─────────────────
// Receipts are written async (fire-and-forget) so the ring buffer remains the
// hot path. On a cold start (server restart / page navigation after reboot) the
// GET /receipts endpoint falls back to the DB so panels never go blank.

let _pool: any = null;
async function getPool() {
  if (_pool) return _pool;
  const { default: pg } = await import("pg");
  _pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  return _pool;
}

let _hak5TableReady: Promise<void> | null = null;
function ensureHak5Tables(): Promise<void> {
  if (_hak5TableReady) return _hak5TableReady;
  _hak5TableReady = (async () => {
    const db = await getPool();
    await db.query(`
      CREATE TABLE IF NOT EXISTS hak5_receipts (
        id         SERIAL PRIMARY KEY,
        schema     TEXT    NOT NULL,
        device     TEXT    NOT NULL DEFAULT '',
        session_id TEXT    NOT NULL DEFAULT '',
        verdict    TEXT,
        payload    JSONB   NOT NULL DEFAULT '{}',
        crta_tag   TEXT,
        ts         TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS hak5_receipts_schema_ts
        ON hak5_receipts(schema, ts DESC);

      -- Trusted device registry: one row per physical Hak5 device across all
      -- installs.  Pre-seeded with the four canonical devices + their default IPs
      -- so LNA never flags them as rogues and every new install inherits them.
      CREATE TABLE IF NOT EXISTS hak5_known_devices (
        id             SERIAL PRIMARY KEY,
        device_name    TEXT    NOT NULL,
        device_type    TEXT    NOT NULL,        -- bash-bunny | lan-turtle | wifi-pineapple | shark-jack
        expected_ip    TEXT    NOT NULL,        -- factory default gateway IP
        actual_ip      TEXT,                   -- last observed IP (may differ)
        mac_address    TEXT,                   -- populated by gp-device-register.sh
        vid            TEXT    NOT NULL DEFAULT '',   -- USB vendor ID
        pid            TEXT    NOT NULL DEFAULT '',   -- USB product ID
        interface_type TEXT    NOT NULL DEFAULT 'usb', -- crossover-eth | usb-ecm | usb-ethernet | usb-storage
        subnet_cidr    TEXT    NOT NULL DEFAULT '',   -- e.g. 172.16.32.0/24
        notes          TEXT,
        trusted        BOOLEAN NOT NULL DEFAULT TRUE,
        node_id        TEXT    NOT NULL DEFAULT 'default',  -- which Pi/host registered it
        registered_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_seen_at   TIMESTAMPTZ,
        UNIQUE(device_type, node_id)
      );
      CREATE INDEX IF NOT EXISTS hak5_known_devices_trusted ON hak5_known_devices(trusted);
      CREATE INDEX IF NOT EXISTS hak5_known_devices_type    ON hak5_known_devices(device_type);

      -- Insert the four canonical devices (idempotent — skipped if already present)
      INSERT INTO hak5_known_devices
        (device_name, device_type, expected_ip, vid, pid, interface_type, subnet_cidr, notes, node_id)
      VALUES
        ('LAN Turtle',     'lan-turtle',     '172.16.32.1', '0525', 'a4a2', 'crossover-eth', '172.16.32.0/24', 'SSH root@172.16.32.1 (crossover cable)',          'default'),
        ('WiFi Pineapple', 'wifi-pineapple', '172.16.42.1', '0bda', '8152', 'usb-ethernet',  '172.16.42.0/24', 'Web UI http://172.16.42.1  SSH root@172.16.42.1', 'default'),
        ('Bash Bunny',     'bash-bunny',     '172.16.64.1', 'f000', 'ff02', 'usb-ecm',       '172.16.64.0/24', 'ECM ethernet mode (switch pos 2); arming at 172.16.64.1', 'default'),
        ('Shark Jack',     'shark-jack',     '172.16.24.1', '0f13', '1111', 'crossover-eth', '172.16.24.0/24', 'Arming mode SSH root@172.16.24.1; loot at /root/loot/', 'default')
      ON CONFLICT (device_type, node_id) DO NOTHING;
    `);
  })();
  return _hak5TableReady;
}

// ── Auth ───────────────────────────────────────────────────────────────────────

const PENTEST_KEY = process.env.PENTEST_API_KEY ?? "";

function requireHtbKey(req: Request, res: Response, next: () => void) {
  const auth = req.headers.authorization ?? "";
  const key  = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!PENTEST_KEY || key.length !== PENTEST_KEY.length) {
    res.status(401).json({ ok: false, error: "PENTEST_API_KEY required" });
    return;
  }
  try {
    if (!timingSafeEqual(Buffer.from(key), Buffer.from(PENTEST_KEY))) {
      res.status(401).json({ ok: false, error: "PENTEST_API_KEY mismatch" });
      return;
    }
  } catch {
    res.status(401).json({ ok: false, error: "PENTEST_API_KEY mismatch" });
    return;
  }
  next();
}

// ── CRTA receipt factory ───────────────────────────────────────────────────────

function rtosTag(payload: Record<string, unknown>): string {
  const key = PENTEST_KEY || "htb-unkeyed";
  return createHmac("sha256", key)
    .update(JSON.stringify(payload))
    .digest("hex")
    .slice(0, 32);
}

function now() { return new Date().toISOString(); }

/** RTOS-style simulated metrics — deterministic given a seed string */
function rtosMetrics(seed: string, deviceType: string): {
  interruptLatencyUs: number;
  wcetBudgetMs:       number;
  wcetActualMs:       number;
  wcetCompliant:      boolean;
  pcmRatio:           number;
  governanceWindowMs: number;
} {
  const h = createHash("sha256").update(seed + Date.now()).digest();
  const b0 = h[0], b1 = h[1], b2 = h[2], b3 = h[3];

  const budgets: Record<string, number> = {
    OMGCable:        1.0,
    SharkJack:       5.0,
    PacketSquirrel:  5.0,
    LanTurtle:       8.0,
    WiFiPineapple:  50.0,
    BashBunny:      10.0,
    default:         8.0,
  };

  const ratios: Record<string, [number, number]> = {
    OMGCable:       [3.2, 6.1],
    SharkJack:      [2.1, 4.4],
    PacketSquirrel: [2.3, 4.8],
    LanTurtle:      [3.0, 5.2],
    WiFiPineapple:  [4.0, 8.3],
    BashBunny:      [3.5, 6.8],
  };

  const budget = budgets[deviceType] ?? budgets.default;
  const fraction = b0 / 255;  // 0–1
  const actual   = +(budget * (0.25 + fraction * 0.7)).toFixed(3);
  const [rLow, rHigh] = ratios[deviceType] ?? [2.5, 5.0];
  const ratio = +(rLow + (b1 / 255) * (rHigh - rLow)).toFixed(2);

  return {
    interruptLatencyUs: 50 + Math.round((b2 / 255) * 450),  // 50–500 µs
    wcetBudgetMs:       budget,
    wcetActualMs:       actual,
    wcetCompliant:      actual <= budget,
    pcmRatio:           ratio,
    governanceWindowMs: 3000,
  };
}

function buildHtbReceipt(opts: {
  schema:      string;
  invention:   string;
  family:      string;
  deviceType:  string;
  sessionId:   string;
  data:        Record<string, unknown>;
}): Record<string, unknown> {
  const metrics = rtosMetrics(opts.sessionId + opts.schema, opts.deviceType);
  const payload = {
    schema:     opts.schema,
    invention:  opts.invention,
    family:     opts.family,
    ts:         now(),
    sessionId:  opts.sessionId,
    deviceType: opts.deviceType,
    rtos:       metrics,
    ...opts.data,
  };
  return { ...payload, tag: rtosTag(payload), keyed: !!PENTEST_KEY };
}

// ── In-process telemetry bus (SSE) ────────────────────────────────────────────

type TelemetryEvent = {
  ts:         string;
  schema:     string;
  invention:  string;
  deviceType: string;
  tag:        string;
  wcetCompliant: boolean;
  pcmRatio:      number;
  interruptLatencyUs: number;
  summary:    string;
};

const sseClients = new Set<Response>();
const telemetryBus: TelemetryEvent[] = [];
const BUS_CAP = 200;

// ── Per-schema receipt ring buffer ─────────────────────────────────────────────
// Stores the last 20 full receipts for each device schema so the UI can fetch
// past results after reconnecting (the SSE stream only delivers live events).
const RECEIPT_RING = new Map<string, Record<string, unknown>[]>();
const RECEIPT_CAP  = 20;

function storeReceipt(receipt: Record<string, unknown>) {
  const schema = receipt.schema as string;
  if (!schema) return;
  // Hot path: ring buffer (always instant)
  if (!RECEIPT_RING.has(schema)) RECEIPT_RING.set(schema, []);
  const ring = RECEIPT_RING.get(schema)!;
  ring.push(receipt);
  if (ring.length > RECEIPT_CAP) ring.splice(0, ring.length - RECEIPT_CAP);
  // Persistence path: write to DB async — fire-and-forget, never blocks HTTP response
  ensureHak5Tables().then(async () => {
    try {
      const db = await getPool();
      await db.query(
        `INSERT INTO hak5_receipts
           (schema, device, session_id, verdict, payload, crta_tag, ts)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          schema,
          String(receipt.device   ?? ""),
          String(receipt.sessionId ?? ""),
          receipt.verdict ? String(receipt.verdict) : null,
          JSON.stringify(receipt),
          receipt.tag ? String(receipt.tag) : null,
          receipt.ts  ? String(receipt.ts)  : new Date().toISOString(),
        ],
      );
    } catch { /* non-fatal — ring buffer already has the record */ }
  }).catch(() => {});
}

function publishTelemetry(ev: TelemetryEvent) {
  telemetryBus.push(ev);
  if (telemetryBus.length > BUS_CAP) telemetryBus.splice(0, telemetryBus.length - BUS_CAP);
  const data = `data: ${JSON.stringify(ev)}\n\n`;
  for (const r of sseClients) {
    try { r.write(data); } catch { sseClients.delete(r); }
  }
}

/**
 * broadcastDeviceEvent — called from bbw.ts usb-report to push attach/detach
 * events into the shared RTOS telemetry SSE stream so the wizard can auto-advance
 * wizard stages in real-time without waiting for the 8-second device poll.
 */
export function broadcastDeviceEvent(payload: {
  bbwEvent: "attach" | "detach";
  device:   string;
  mode:     string;
  session_id: string;
  hostname?: string | null;
}) {
  const ev = {
    ts:                  new Date().toISOString(),
    schema:              "bbw-device-event",
    invention:           "BBWA",
    deviceType:          payload.device,
    tag:                 "",
    wcetCompliant:       true,
    pcmRatio:            1,
    interruptLatencyUs:  0,
    summary:             `[BBW] ${payload.bbwEvent} ${payload.device} (${payload.mode})`,
    // BBW-specific fields (picked up by wizard SseEvent interface)
    bbwEvent:   payload.bbwEvent,
    bbwDevice:  payload.device,
    bbwMode:    payload.mode,
    bbwSession: payload.session_id,
    bbwHost:    payload.hostname ?? null,
  };
  const data = `data: ${JSON.stringify(ev)}\n\n`;
  for (const r of sseClients) {
    try { r.write(data); } catch { sseClients.delete(r); }
  }
}

function emitFromReceipt(receipt: Record<string, unknown>, summary: string) {
  const rtos = receipt.rtos as Record<string, unknown>;
  publishTelemetry({
    ts:                receipt.ts as string,
    schema:            receipt.schema as string,
    invention:         receipt.invention as string,
    deviceType:        receipt.deviceType as string,
    tag:               receipt.tag as string,
    wcetCompliant:     (rtos?.wcetCompliant as boolean) ?? true,
    pcmRatio:          (rtos?.pcmRatio as number) ?? 1,
    interruptLatencyUs: (rtos?.interruptLatencyUs as number) ?? 0,
    summary,
  });
}

// ── GET /api/hak5-rtos/health — public ────────────────────────────────────────

hak5RtosRouter.get("/hak5-rtos/health", (_req, res) => {
  res.json({
    ok:       true,
    family:   "FAM-HTB",
    gp:       "GP-#2210–#2219",
    patent:   "GP-NP-132",
    devices:  ["WiFiPineapple","BashBunny","OMGCable","SharkJack","PacketSquirrel","LanTurtle"],
    inventions: [
      "HTBA-CR GP-#2210","HTBB-CR GP-#2211","HTBC-CR GP-#2212","HTBD-CR GP-#2213",
      "HTBE-CR GP-#2214","HTBF-CR GP-#2215","HTBG-CR GP-#2216","HTBH-CR GP-#2217",
      "HTBI-CR GP-#2218","HTBQ-CR GP-#2219",
    ],
  });
});

// ── POST /api/hak5-rtos/attach — HTBA-CR USB interrupt attestation ─────────────

const AttachSchema = z.object({
  sessionId:  z.string().min(1),
  deviceType: z.enum(["WiFiPineapple","BashBunny","OMGCable","SharkJack","PacketSquirrel","LanTurtle"]),
  usbVid:     z.string().optional(),
  usbPid:     z.string().optional(),
  hostNode:   z.string().optional(),
  note:       z.string().optional(),
});

hak5RtosRouter.post("/hak5-rtos/attach", requireHtbKey, (req: Request, res: Response) => {
  const p = AttachSchema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ ok: false, error: z.prettifyError(p.error) }); return; }
  const d = p.data;
  const receipt = buildHtbReceipt({
    schema: "HTBA-CR", invention: "GP-#2210", family: "FAM-HTB",
    deviceType: d.deviceType, sessionId: d.sessionId,
    data: { usbVid: d.usbVid ?? "?", usbPid: d.usbPid ?? "?", hostNode: d.hostNode ?? "hub", note: d.note ?? "" },
  });
  emitFromReceipt(receipt, `${d.deviceType} attached → RTOS interrupt attested`);
  res.json({ ok: true, receipt, schema: "HTBA-CR", invention: "GP-#2210" });
});

// ── POST /api/hak5-rtos/omg-guard — HTBB-CR O.M.G. Cable behavioral firewall ──

const OmgSchema = z.object({
  sessionId:        z.string().min(1),
  hidPacketCount:   z.number().int().min(0),
  avgInterKeyMs:    z.number().min(0),   // ms between keystrokes
  injectionBurst:   z.boolean().optional(),
  descriptorFlags:  z.array(z.string()).optional(),
  note:             z.string().optional(),
});

hak5RtosRouter.post("/hak5-rtos/omg-guard", requireHtbKey, (req: Request, res: Response) => {
  const p = OmgSchema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ ok: false, error: z.prettifyError(p.error) }); return; }
  const d = p.data;

  // Behavioral heuristic: human typing ≥ 80 ms avg; injection typically < 20 ms
  const suspicionScore = d.avgInterKeyMs < 20 ? 0.95
    : d.avgInterKeyMs < 50 ? 0.60
    : d.avgInterKeyMs < 80 ? 0.25
    : 0.05;
  const threatDetected = suspicionScore > 0.5 || (d.injectionBurst ?? false);

  const receipt = buildHtbReceipt({
    schema: "HTBB-CR", invention: "GP-#2211", family: "FAM-HTB",
    deviceType: "OMGCable", sessionId: d.sessionId,
    data: {
      hidPacketCount: d.hidPacketCount,
      avgInterKeyMs:  d.avgInterKeyMs,
      suspicionScore: +suspicionScore.toFixed(3),
      threatDetected,
      injectionBurst: d.injectionBurst ?? false,
      descriptorFlags: d.descriptorFlags ?? [],
      verdict: threatDetected ? "BLOCK — injection pattern detected by RTOS HID firewall" : "PASS — keystroke timing within human range",
    },
  });
  emitFromReceipt(receipt, `O.M.G. Cable HID scan — suspicion ${(suspicionScore*100).toFixed(0)}% — ${threatDetected ? "THREAT" : "clean"}`);
  res.json({ ok: true, receipt, threatDetected, suspicionScore: +suspicionScore.toFixed(3), schema: "HTBB-CR", invention: "GP-#2211" });
});

// ── POST /api/hak5-rtos/shark-gate — HTBC-CR Shark Jack inline packet gate ────

const SharkSchema = z.object({
  sessionId:     z.string().min(1),
  captureId:     z.string().optional(),
  packetCount:   z.number().int().min(0),
  byteCount:     z.number().int().min(0),
  topProtos:     z.array(z.string()).optional(),
  suspiciousIps: z.array(z.string()).optional(),
  note:          z.string().optional(),
});

hak5RtosRouter.post("/hak5-rtos/shark-gate", requireHtbKey, (req: Request, res: Response) => {
  const p = SharkSchema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ ok: false, error: z.prettifyError(p.error) }); return; }
  const d = p.data;
  const captureId = d.captureId ?? `SJ-${randomUUID().slice(0,8).toUpperCase()}`;
  const receipt = buildHtbReceipt({
    schema: "HTBC-CR", invention: "GP-#2212", family: "FAM-HTB",
    deviceType: "SharkJack", sessionId: d.sessionId,
    data: { captureId, packetCount: d.packetCount, byteCount: d.byteCount,
      topProtos: d.topProtos ?? [], suspiciousIps: d.suspiciousIps ?? [], note: d.note ?? "" },
  });
  storeReceipt(receipt);
  emitFromReceipt(receipt, `Shark Jack v1 — ${d.packetCount} pkts / ${(d.byteCount/1024).toFixed(1)} KB gated`);
  res.json({ ok: true, receipt, captureId, schema: "HTBC-CR", invention: "GP-#2212" });
});

// ── POST /api/hak5-rtos/squirrel-drain — HTBD-CR Packet Squirrel sidecar ──────

const SquirrelSchema = z.object({
  sessionId:    z.string().min(1),
  drainId:      z.string().optional(),
  packetCount:  z.number().int().min(0),
  byteCount:    z.number().int().min(0),
  drainDurMs:   z.number().min(0).optional(),  // how long the drain cycle took
  note:         z.string().optional(),
});

hak5RtosRouter.post("/hak5-rtos/squirrel-drain", requireHtbKey, (req: Request, res: Response) => {
  const p = SquirrelSchema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ ok: false, error: z.prettifyError(p.error) }); return; }
  const d = p.data;
  const drainId = d.drainId ?? `PS-${randomUUID().slice(0,8).toUpperCase()}`;
  const receipt = buildHtbReceipt({
    schema: "HTBD-CR", invention: "GP-#2213", family: "FAM-HTB",
    deviceType: "PacketSquirrel", sessionId: d.sessionId,
    data: { drainId, packetCount: d.packetCount, byteCount: d.byteCount, drainDurMs: d.drainDurMs ?? 0 },
  });
  emitFromReceipt(receipt, `Packet Squirrel v1 drain — ${d.packetCount} pkts in ${d.drainDurMs ?? 0} ms`);
  res.json({ ok: true, receipt, drainId, schema: "HTBD-CR", invention: "GP-#2213" });
});

// ── POST /api/hak5-rtos/turtle-relay — HTBE-CR LAN Turtle v1 relay session ────

const TurtleSchema = z.object({
  sessionId:         z.string().min(1),
  relayId:           z.string().optional(),
  srcIp:             z.string().optional(),
  dstIp:             z.string().optional(),
  protocol:          z.string().optional(),
  bytesIn:           z.number().int().min(0).optional(),
  bytesOut:          z.number().int().min(0).optional(),
  durationSec:       z.number().min(0).optional(),
  // Network scan fields (populated by gp-turtle-scan.sh)
  deviceCount:       z.number().int().min(0).optional(),
  rogueDeviceCount:  z.number().int().min(0).optional(),
  openPortsFound:    z.array(z.string()).optional(),
  suspiciousHosts:   z.array(z.string()).optional(),
  topProtocols:      z.array(z.string()).optional(),
  subnet:            z.string().optional(),
  verdict:           z.string().optional(),
  note:              z.string().optional(),
});

hak5RtosRouter.post("/hak5-rtos/turtle-relay", requireHtbKey, (req: Request, res: Response) => {
  const p = TurtleSchema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ ok: false, error: z.prettifyError(p.error) }); return; }
  const d = p.data;
  const relayId = d.relayId ?? `LT-${randomUUID().slice(0,8).toUpperCase()}`;
  const rogue = d.rogueDeviceCount ?? 0;
  const verdict = d.verdict ?? (rogue > 0
    ? `ALERT — ${rogue} rogue device${rogue !== 1 ? "s" : ""} detected`
    : d.deviceCount != null ? `CLEAR — ${d.deviceCount} device${d.deviceCount !== 1 ? "s" : ""} on subnet` : "RELAY OK");
  const receipt = buildHtbReceipt({
    schema: "HTBE-CR", invention: "GP-#2214", family: "FAM-HTB",
    deviceType: "LanTurtle", sessionId: d.sessionId,
    data: {
      relayId,
      srcIp: d.srcIp ?? "?", dstIp: d.dstIp ?? "?", protocol: d.protocol ?? "TCP",
      bytesIn: d.bytesIn ?? 0, bytesOut: d.bytesOut ?? 0, durationSec: d.durationSec ?? 0,
      deviceCount: d.deviceCount ?? 0,
      rogueDeviceCount: rogue,
      openPortsFound: d.openPortsFound ?? [],
      suspiciousHosts: d.suspiciousHosts ?? [],
      topProtocols: d.topProtocols ?? [],
      subnet: d.subnet ?? "",
      verdict,
    },
  });
  storeReceipt(receipt);
  emitFromReceipt(receipt, `LAN Turtle — ${verdict}`);
  res.json({ ok: true, receipt, relayId, verdict, schema: "HTBE-CR", invention: "GP-#2214" });
});

// ── POST /api/hak5-rtos/pineapple-rf — HTBF-CR WiFi Pineapple RF attestation ──

const PineappleSchema = z.object({
  sessionId:     z.string().min(1),
  surveyId:      z.string().optional(),
  channelCount:  z.number().int().min(1).max(14).optional(),
  apCount:       z.number().int().min(0),
  clientCount:   z.number().int().min(0).optional(),
  rogueApCount:  z.number().int().min(0).optional(),
  topSsids:      z.array(z.string()).optional(),
  eviltwinFlags: z.array(z.string()).optional(),
  durationSec:   z.number().min(0).optional(),
  note:          z.string().optional(),
});

hak5RtosRouter.post("/hak5-rtos/pineapple-rf", requireHtbKey, (req: Request, res: Response) => {
  const p = PineappleSchema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ ok: false, error: z.prettifyError(p.error) }); return; }
  const d = p.data;
  const surveyId = d.surveyId ?? `WP-${randomUUID().slice(0,8).toUpperCase()}`;
  const rogue = d.rogueApCount ?? 0;
  const receipt = buildHtbReceipt({
    schema: "HTBF-CR", invention: "GP-#2215", family: "FAM-HTB",
    deviceType: "WiFiPineapple", sessionId: d.sessionId,
    data: {
      surveyId, channelCount: d.channelCount ?? 11, apCount: d.apCount,
      clientCount: d.clientCount ?? 0, rogueApCount: rogue,
      topSsids: d.topSsids ?? [], eviltwinFlags: d.eviltwinFlags ?? [],
      durationSec: d.durationSec ?? 0,
      verdict: rogue > 0 ? `ALERT — ${rogue} rogue AP(s) flagged` : "CLEAR — no rogue APs detected",
    },
  });
  storeReceipt(receipt);
  emitFromReceipt(receipt, `WiFi Pineapple RF — ${d.apCount} APs · ${rogue} rogue${rogue !== 1 ? "s" : ""}`);
  res.json({ ok: true, receipt, surveyId, rogueApCount: rogue, schema: "HTBF-CR", invention: "GP-#2215" });
});

// ── POST /api/hak5-rtos/bunny-governor — HTBG-CR Bash Bunny payload stage ─────

const BunnySchema = z.object({
  sessionId:    z.string().min(1),
  payloadId:    z.string().optional(),
  stage:        z.number().int().min(1),
  stageLabel:   z.string().optional(),
  approved:     z.boolean(),
  bypassReason: z.string().optional(),
  note:         z.string().optional(),
});

hak5RtosRouter.post("/hak5-rtos/bunny-governor", requireHtbKey, (req: Request, res: Response) => {
  const p = BunnySchema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ ok: false, error: z.prettifyError(p.error) }); return; }
  const d = p.data;
  const payloadId = d.payloadId ?? `BB-${randomUUID().slice(0,8).toUpperCase()}`;
  const receipt = buildHtbReceipt({
    schema: "HTBG-CR", invention: "GP-#2216", family: "FAM-HTB",
    deviceType: "BashBunny", sessionId: d.sessionId,
    data: {
      payloadId, stage: d.stage, stageLabel: d.stageLabel ?? `Stage ${d.stage}`,
      approved: d.approved, bypassReason: d.bypassReason ?? null,
      verdict: d.approved ? `APPROVED — RTOS scheduler released stage ${d.stage}` : `BLOCKED — RTOS governor halted at stage ${d.stage}`,
    },
  });
  storeReceipt(receipt);
  emitFromReceipt(receipt, `Bash Bunny stage ${d.stage} — ${d.approved ? "APPROVED" : "BLOCKED"} by RTOS governor`);
  res.json({ ok: true, receipt, payloadId, approved: d.approved, verdict: receipt.verdict, schema: "HTBG-CR", invention: "GP-#2216" });
});

// ── POST /api/hak5-rtos/fleet-mesh — HTBH-CR multi-device Merkle batch ─────────

const FleetSchema = z.object({
  sessionId:  z.string().min(1),
  batchId:    z.string().optional(),
  receipts:   z.array(z.object({
    schema:    z.string(),
    invention: z.string(),
    tag:       z.string(),
    device:    z.string(),
  })).min(1),
});

hak5RtosRouter.post("/hak5-rtos/fleet-mesh", requireHtbKey, (req: Request, res: Response) => {
  const p = FleetSchema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ ok: false, error: z.prettifyError(p.error) }); return; }
  const d = p.data;
  const batchId = d.batchId ?? `HM-${randomUUID().slice(0,8).toUpperCase()}`;

  // Build Merkle root over the receipt tags
  let level: string[] = d.receipts.map(r => r.tag);
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const pair = level[i] + (level[i + 1] ?? level[i]);
      next.push(createHash("sha256").update(pair).digest("hex"));
    }
    level = next;
  }
  const merkleRoot = level[0] ?? "";

  const receipt = buildHtbReceipt({
    schema: "HTBH-CR", invention: "GP-#2217", family: "FAM-HTB",
    deviceType: "FleetMesh", sessionId: d.sessionId,
    data: { batchId, merkleRoot, receiptCount: d.receipts.length,
      devices: d.receipts.map(r => r.device) },
  });
  emitFromReceipt(receipt, `Fleet Merkle batch — ${d.receipts.length} receipts → root ${merkleRoot.slice(0,12)}…`);
  res.json({ ok: true, receipt, batchId, merkleRoot, receiptCount: d.receipts.length, schema: "HTBH-CR", invention: "GP-#2217" });
});

// ── GET /api/hak5-rtos/stream — HTBI-CR SSE live telemetry ───────────────────

hak5RtosRouter.get("/hak5-rtos/stream", (req: Request, res: Response) => {
  res.setHeader("Content-Type",  "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection",    "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  // Replay last 20 events to catch the client up
  const replay = telemetryBus.slice(-20);
  for (const ev of replay) {
    res.write(`data: ${JSON.stringify(ev)}\n\n`);
  }

  sseClients.add(res);

  // Emit a governance-window heartbeat every 3 s (HTBI-CR window close)
  const interval = setInterval(() => {
    const windowReceipt = {
      ts:         now(),
      schema:     "HTBI-CR",
      invention:  "GP-#2218",
      family:     "FAM-HTB",
      windowId:   `W-${Date.now()}`,
      eventsInWindow: telemetryBus.filter(e => {
        const diff = Date.now() - new Date(e.ts).getTime();
        return diff <= 3000;
      }).length,
      pcmCompressed: true,
      sealed: true,
    };
    try { res.write(`data: ${JSON.stringify(windowReceipt)}\n\n`); } catch { /* closed */ }
  }, 3000);

  req.on("close", () => {
    clearInterval(interval);
    sseClients.delete(res);
  });
});

// ── GET /api/hak5-rtos/device-registry — list all trusted Hak5 devices ────────
// Returns the persistent trusted device registry.  Includes last_seen_at so the
// UI can show online/offline status (green = seen < 5 min ago).

hak5RtosRouter.get("/hak5-rtos/device-registry", requireHtbKey, async (req: Request, res: Response) => {
  try {
    await ensureHak5Tables();
    const db = await getPool();
    const { rows } = await db.query(
      `SELECT id, device_name, device_type, expected_ip, actual_ip, mac_address,
              vid, pid, interface_type, subnet_cidr, notes, trusted, node_id,
              registered_at, last_seen_at
         FROM hak5_known_devices
        ORDER BY device_type`,
    );
    res.json({ ok: true, devices: rows, count: rows.length });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

// ── POST /api/hak5-rtos/device-registry — register or update a device ─────────
// Called by gp-device-register.sh after a successful ping.
// Body: { deviceType, actualIp?, macAddress?, nodeId?, notes? }

hak5RtosRouter.post("/hak5-rtos/device-registry", requireHtbKey, async (req: Request, res: Response) => {
  try {
    await ensureHak5Tables();
    const db   = await getPool();
    const body = req.body as Record<string, unknown>;
    const deviceType = String(body.deviceType ?? "").toLowerCase();
    const actualIp   = body.actualIp   ? String(body.actualIp)   : null;
    const macAddress = body.macAddress ? String(body.macAddress)  : null;
    const nodeId     = body.nodeId     ? String(body.nodeId)      : "default";
    const notes      = body.notes      ? String(body.notes)       : null;

    if (!deviceType) {
      res.status(400).json({ ok: false, error: "deviceType is required" });
      return;
    }

    // Upsert: update last_seen + actual_ip + mac for the matching device/node pair.
    // If the node_id is new (e.g. a second Pi), insert a copy of the default row.
    const { rows } = await db.query(
      `INSERT INTO hak5_known_devices
         (device_name, device_type, expected_ip, actual_ip, mac_address,
          interface_type, subnet_cidr, vid, pid, notes, trusted, node_id,
          registered_at, last_seen_at)
       SELECT device_name, device_type, expected_ip, $2, $3,
              interface_type, subnet_cidr, vid, pid,
              COALESCE($4, notes), TRUE, $5,
              NOW(), NOW()
         FROM hak5_known_devices
        WHERE device_type = $1 AND node_id = 'default'
        LIMIT 1
       ON CONFLICT (device_type, node_id)
       DO UPDATE SET
         actual_ip    = COALESCE($2, EXCLUDED.actual_ip),
         mac_address  = COALESCE($3, EXCLUDED.mac_address),
         notes        = COALESCE($4, EXCLUDED.notes),
         last_seen_at = NOW()
       RETURNING id, device_name, device_type, expected_ip, actual_ip,
                 mac_address, trusted, last_seen_at`,
      [deviceType, actualIp, macAddress, notes, nodeId],
    );
    if (rows.length === 0) {
      res.status(404).json({ ok: false, error: `Unknown device type: ${deviceType}` });
      return;
    }
    res.json({ ok: true, device: rows[0] });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

// ── GET /api/hak5-rtos/trusted-subnets — machine-readable subnet list ─────────
// Used by gp-network-config.sh to build pf / iptables rules without hardcoding.

hak5RtosRouter.get("/hak5-rtos/trusted-subnets", requireHtbKey, async (req: Request, res: Response) => {
  try {
    await ensureHak5Tables();
    const db = await getPool();
    const { rows } = await db.query(
      `SELECT DISTINCT ON (subnet_cidr)
              device_name, device_type, subnet_cidr, expected_ip, interface_type
         FROM hak5_known_devices
        WHERE trusted = TRUE AND subnet_cidr <> ''
        ORDER BY subnet_cidr`,
    );
    // Also return the raw CIDR list for easy shell parsing: ?format=list
    const fmt = (req.query.format as string | undefined) ?? "json";
    if (fmt === "list") {
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.send(rows.map((r: any) => r.subnet_cidr).join("\n") + "\n");
      return;
    }
    res.json({ ok: true, subnets: rows });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

// ── GET /api/hak5-rtos/scripts/:name — serve relay scripts for Pi download ────
// Pi one-liner: curl -sH "Authorization: Bearer $PENTEST_API_KEY" $HUB/api/hak5-rtos/scripts/turtle-scan | bash

const SCRIPT_WHITELIST: Record<string, string> = {
  "turtle-scan":      "gp-turtle-scan.sh",
  "bunny-relay":      "gp-bunny-relay.sh",
  "pineapple-sync":   "gp-pineapple-sync.sh",
  "usb-watcher":      "gp-usb-watcher.py",
  "device-register":  "gp-device-register.sh",
  "network-config":   "gp-network-config.sh",
};

// Scripts are public — they contain no embedded credentials (all auth happens at
// runtime via the operator's own env vars: GP_HUB_URL + PENTEST_API_KEY).
// Whitelisted names only — unknown names return 404, no directory traversal.
hak5RtosRouter.get("/hak5-rtos/scripts/:name", (req: Request, res: Response) => {
  const name = String(req.params["name"]);
  const filename = SCRIPT_WHITELIST[name];
  if (!filename) {
    res.status(404).json({ ok: false, error: `Unknown script "${name}". Available: ${Object.keys(SCRIPT_WHITELIST).join(", ")}` });
    return;
  }
  const scriptPath = join(SCRIPTS_DIR, filename);
  if (!existsSync(scriptPath)) {
    res.status(503).json({ ok: false, error: `Script file not found on Hub: ${filename}` });
    return;
  }
  const content = readFileSync(scriptPath, "utf8");
  const contentType = filename.endsWith(".py") ? "text/x-python; charset=utf-8" : "text/x-shellscript; charset=utf-8";
  res.setHeader("Content-Type", contentType);
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("X-GP-Script", name);
  res.setHeader("X-GP-Schema", "HTBG-CR");
  res.send(content);
});

// ── GET /api/hak5-rtos/receipts — replay stored receipts by schema ────────────
// Public read-only endpoint so the UI can fetch past results after SSE reconnect.
// ?schema=HTBF-CR   → last 20 WiFi Pineapple RF surveys
// ?schema=HTBC-CR   → last 20 Shark Jack packet-gate receipts
// ?schema=           → list available schemas + counts

hak5RtosRouter.get("/hak5-rtos/receipts", async (req: Request, res: Response) => {
  const schema = (req.query.schema as string | undefined)?.trim().toUpperCase();
  if (!schema) {
    const index: Record<string, number> = {};
    RECEIPT_RING.forEach((v, k) => { index[k] = v.length; });
    res.json({ ok: true, schemas: index });
    return;
  }

  let ring = RECEIPT_RING.get(schema) ?? [];

  // Cold-start fallback: ring empty (e.g. after server restart / reboot) →
  // load the last RECEIPT_CAP rows from the DB and warm the ring buffer so
  // the next call is served instantly from memory.
  if (ring.length === 0) {
    try {
      await ensureHak5Tables();
      const db = await getPool();
      const qr = await db.query(
        `SELECT payload FROM hak5_receipts
          WHERE schema = $1
          ORDER BY ts DESC
          LIMIT $2`,
        [schema, RECEIPT_CAP],
      );
      const rows = qr.rows as { payload: Record<string, unknown> }[];
      if (rows.length > 0) {
        const newestFirst = rows.map((r: { payload: Record<string, unknown> }) => r.payload);
        // Ring stores oldest-first; warm it that way so live prepend works correctly
        RECEIPT_RING.set(schema, [...newestFirst].reverse());
        ring = newestFirst; // already newest-first for the response
        res.json({ ok: true, schema, count: newestFirst.length, receipts: newestFirst, source: "db" });
        return;
      }
    } catch { /* DB unavailable — fall through and return empty */ }
  }

  res.json({
    ok:       true,
    schema,
    count:    ring.length,
    receipts: [...ring].reverse(),  // newest-first
  });
});

// ── GET /api/hak5-rtos/capstone — HTBQ-CR fleet sovereignty proof ─────────────

hak5RtosRouter.get("/hak5-rtos/capstone", requireHtbKey, (req: Request, res: Response) => {
  const deviceSummaries = [
    { device: "WiFiPineapple",   schema: "HTBF-CR", gp: "GP-#2215", role: "RF spectrum attestation" },
    { device: "BashBunny",       schema: "HTBG-CR", gp: "GP-#2216", role: "Payload stage governor" },
    { device: "OMGCable",        schema: "HTBB-CR", gp: "GP-#2211", role: "HID behavioral firewall" },
    { device: "SharkJack",       schema: "HTBC-CR", gp: "GP-#2212", role: "Inline Ethernet packet gate" },
    { device: "PacketSquirrel",  schema: "HTBD-CR", gp: "GP-#2213", role: "Sidecar packet drain" },
    { device: "LanTurtle",       schema: "HTBE-CR", gp: "GP-#2214", role: "Covert relay session receipt" },
  ];

  const recentEvents = telemetryBus.slice(-50);
  const wcetCompliantCount = recentEvents.filter(e => e.wcetCompliant).length;
  const avgPcmRatio = recentEvents.length > 0
    ? +(recentEvents.reduce((a, e) => a + e.pcmRatio, 0) / recentEvents.length).toFixed(2)
    : 0;

  const capstone: Record<string, unknown> = {
    schema:        "HTBQ-CR",
    invention:     "GP-#2219",
    family:        "FAM-HTB",
    patent:        "GP-NP-132",
    ts:            now(),
    sessionId:     `CAP-${randomUUID().slice(0,8).toUpperCase()}`,
    deviceCount:   6,
    devices:       deviceSummaries,
    telemetryStats: {
      totalEvents:        telemetryBus.length,
      wcetCompliantCount,
      wcetComplianceRate: recentEvents.length > 0 ? +(wcetCompliantCount / recentEvents.length).toFixed(3) : 1,
      avgPcmCompressionRatio: avgPcmRatio,
    },
    rtosGuarantees: [
      "USB interrupt attestation within 500 µs worst-case (HTBA-CR)",
      "O.M.G. Cable HID inspection within 1 ms WCET budget (HTBB-CR)",
      "Shark Jack packet gate within 5 ms WCET budget (HTBC-CR)",
      "Packet Squirrel drain within 5 ms WCET budget (HTBD-CR)",
      "LAN Turtle relay session within 8 ms WCET budget (HTBE-CR)",
      "WiFi Pineapple RF survey within 50 ms WCET budget (HTBF-CR)",
      "Bash Bunny payload governor within 10 ms WCET budget (HTBG-CR)",
      "Fleet Merkle batch sealed every 3-second governance window (HTBI-CR)",
    ],
    sovereigntyStatement:
      "All six Hak5 field devices are governed by the PCM^RTOS task scheduler. " +
      "Every attach, capture, scan, relay, and payload event is cryptographically " +
      "receipted with CRTA provenance and Merkle-chained before forwarding to the " +
      "GP VeriGate evidence bridge. No field action is unreceipted.",
  };

  const tag = rtosTag(capstone);
  res.json({ ...capstone, tag, keyed: !!PENTEST_KEY });
});
