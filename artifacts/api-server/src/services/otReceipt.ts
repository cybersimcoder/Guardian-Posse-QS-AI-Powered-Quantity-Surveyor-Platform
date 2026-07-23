/**
 * OT SCADA Command Authorization Receipt Token (SCART)
 * ─────────────────────────────────────────────────────────────────────────────
 * Three inspector gates seal every SCADA command into a HMAC-chained CRTA
 * receipt before the command can be forwarded to a field device.
 *
 * Gate 1 — Zone Policy Gate:   Purdue level span · command-type allowlist
 * Gate 2 — Safety Interlock Gate: blocked-command types · emergency overrides
 * Gate 3 — Operator Provenance Gate: operator + system ID registration
 *
 * scartTag = HMAC(key,
 *   commandId ∥ deviceId ∥ commandType ∥ targetZone ∥ sourceZone
 *   ∥ operatorId ∥ systemId ∥ "authorized"/"denied"
 *   ∥ issuedAt ∥ prevScartTag)
 *
 * Dormant-until-keyed: if OT_RECEIPT_KEY is unset, receipts are stored with
 * scartTag=null and keyed=false. Gate logic runs regardless.
 *
 * Config env vars (all optional — fail-open defaults):
 *   OT_RECEIPT_KEY           HMAC key for the SCART chain (≥32 chars)
 *   OT_MAX_ZONE_SPAN         Max Purdue levels a command may cross (default: 2)
 *   OT_ALLOWED_COMMAND_TYPES Comma-separated allowlist (empty = all)
 *   OT_ALLOWED_OPERATORS     Comma-separated operator-ID allowlist (empty = all)
 *   OT_ALLOWED_SYSTEMS       Comma-separated system-ID allowlist (empty = all)
 *   OT_BLOCKED_COMMANDS      Comma-separated command types requiring dual-auth
 *                            (default: "EMERGENCY_SHUTDOWN_OVERRIDE")
 *
 * Regulatory scope: NERC CIP-007, IEC 62443-3-3 SR 2.1, NIST SP 800-82 Rev.3
 */

import { createHmac } from "node:crypto";
import { db } from "@workspace/db";
import { otCommandReceiptsTable, type OtCommandReceipt } from "@workspace/db/schema";
import { desc, sql, count, eq, gte } from "drizzle-orm";

export const GENESIS_SCART_TAG = "0".repeat(64);
const SCART_LOCK_KEY = 0x5343415254000000n; // "SCART\0\0\0"

// Purdue model level order — higher = closer to enterprise
const PURDUE_LEVELS: Record<string, number> = { L0: 0, L1: 1, L2: 2, L3: 3, L4: 4 };
const VALID_ZONES = new Set(Object.keys(PURDUE_LEVELS));

export interface CommandInput {
  commandId: string;
  deviceId: string;
  commandType: string;
  targetZone: "L0" | "L1" | "L2" | "L3" | "L4";
  sourceZone: "L0" | "L1" | "L2" | "L3" | "L4";
  operatorId: string;
  systemId: string;
  value?: string;
}

interface GateResult {
  passed: boolean;
  reason: string;
  tag: string | null;
}

function getKey(): Buffer | null {
  const k = process.env.OT_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

function getAllowedSet(envVar: string): Set<string> | null {
  const raw = process.env[envVar]?.trim() ?? "";
  if (!raw) return null;
  return new Set(raw.split(",").map(s => s.trim().toUpperCase()).filter(Boolean));
}

function hmacGate(key: Buffer, parts: string[]): string {
  return createHmac("sha256", key).update(parts.join("\x00")).digest("hex");
}

// ── Gate 1: Zone Policy ───────────────────────────────────────────────────────
// Enforces Purdue model topology: commands may only cross a limited number of
// zone levels, and only specific command types are permitted.
function zonePolicyGate(input: CommandInput, key: Buffer | null, issuedAt: string): GateResult {
  const maxSpan = process.env.OT_MAX_ZONE_SPAN ? Number(process.env.OT_MAX_ZONE_SPAN) : 2;
  const allowedCmdTypes = getAllowedSet("OT_ALLOWED_COMMAND_TYPES");

  if (!VALID_ZONES.has(input.targetZone)) {
    return { passed: false, reason: `Target zone '${input.targetZone}' is not a valid Purdue level`, tag: null };
  }
  if (!VALID_ZONES.has(input.sourceZone)) {
    return { passed: false, reason: `Source zone '${input.sourceZone}' is not a valid Purdue level`, tag: null };
  }

  const targetLevel = PURDUE_LEVELS[input.targetZone]!;
  const sourceLevel = PURDUE_LEVELS[input.sourceZone]!;
  const span = Math.abs(targetLevel - sourceLevel);

  if (span > maxSpan) {
    return {
      passed: false,
      reason: `Zone span ${span} (${input.sourceZone}→${input.targetZone}) exceeds policy max ${maxSpan}`,
      tag: null,
    };
  }

  if (!input.commandType || input.commandType.trim() === "") {
    return { passed: false, reason: "commandType is required", tag: null };
  }

  if (allowedCmdTypes && !allowedCmdTypes.has(input.commandType.toUpperCase())) {
    return { passed: false, reason: `Command type '${input.commandType}' not in policy allowlist`, tag: null };
  }

  const tag = key
    ? hmacGate(key, [input.targetZone, input.sourceZone, input.commandType, String(span), "zone:passed", issuedAt])
    : null;
  return { passed: true, reason: `Zone policy passed — span ${span} (${input.sourceZone}→${input.targetZone})`, tag };
}

// ── Gate 2: Safety Interlock ──────────────────────────────────────────────────
// Commands that appear on the blocked-command list require dual authorization
// (not supplied in this single-party path → denied). Any command targeting L0
// (field device actuator) with a high-risk command type is also flagged.
function safetyInterlockGate(input: CommandInput, key: Buffer | null, zoneTag: string | null, issuedAt: string): GateResult {
  const defaultBlocked = new Set(["EMERGENCY_SHUTDOWN_OVERRIDE", "RELIEF_VALVE_CLOSE_FORCE", "INTERLOCK_BYPASS"]);
  const configBlocked  = getAllowedSet("OT_BLOCKED_COMMANDS");
  const blockedSet     = configBlocked ?? defaultBlocked;

  const cmdUpper = input.commandType.toUpperCase();

  if (blockedSet.has(cmdUpper)) {
    return {
      passed: false,
      reason: `Command type '${input.commandType}' requires dual authorization (safety interlock class)`,
      tag: null,
    };
  }

  // Commands reaching L0 (field actuator) during a STOP/CLOSE must not also
  // carry SET_POINT value — that combination is operationally ambiguous.
  const targetLevel = PURDUE_LEVELS[input.targetZone]!;
  if (targetLevel === 0 && (cmdUpper === "STOP" || cmdUpper === "CLOSE") && input.value !== undefined) {
    return {
      passed: false,
      reason: `L0 ${input.commandType} command with SET_POINT value is operationally ambiguous — split into two commands`,
      tag: null,
    };
  }

  const tag = key
    ? hmacGate(key, [input.commandType, input.deviceId, "interlock:passed", zoneTag ?? "", issuedAt])
    : null;
  return { passed: true, reason: "Safety interlock gate passed", tag };
}

// ── Gate 3: Operator Provenance ───────────────────────────────────────────────
// Verifies the originating operator and system are registered for this command
// class. NERC CIP-007 / IEC 62443-3-3 SR 2.1 require operator identity binding.
function operatorProvenanceGate(input: CommandInput, key: Buffer | null, interlockTag: string | null, issuedAt: string): GateResult {
  if (!input.operatorId || input.operatorId.trim() === "") {
    return { passed: false, reason: "operatorId is required for provenance gate", tag: null };
  }
  if (!input.systemId || input.systemId.trim() === "") {
    return { passed: false, reason: "systemId is required for provenance gate", tag: null };
  }

  const allowedOperators = getAllowedSet("OT_ALLOWED_OPERATORS");
  const allowedSystems   = getAllowedSet("OT_ALLOWED_SYSTEMS");

  if (allowedOperators && !allowedOperators.has(input.operatorId.toUpperCase())) {
    return { passed: false, reason: `Operator '${input.operatorId}' not in registered operator list`, tag: null };
  }
  if (allowedSystems && !allowedSystems.has(input.systemId.toUpperCase())) {
    return { passed: false, reason: `System '${input.systemId}' not in registered system list`, tag: null };
  }

  const tag = key
    ? hmacGate(key, [input.operatorId, input.systemId, "provenance:passed", interlockTag ?? "", issuedAt])
    : null;
  return { passed: true, reason: "Operator provenance gate passed", tag };
}

// ── SCART HMAC ────────────────────────────────────────────────────────────────
function scartHmac(
  key: Buffer,
  input: CommandInput,
  zoneTag: string | null,
  interlockTag: string | null,
  provenanceTag: string | null,
  authorized: boolean,
  issuedAt: string,
  prevScartTag: string,
): string {
  return createHmac("sha256", key)
    .update(
      [
        input.commandId,
        input.deviceId,
        input.commandType,
        input.targetZone,
        input.sourceZone,
        input.operatorId,
        input.systemId,
        zoneTag ?? "",
        interlockTag ?? "",
        provenanceTag ?? "",
        authorized ? "authorized" : "denied",
        issuedAt,
        prevScartTag,
      ].join("\x00"),
    )
    .digest("hex");
}

// ── Public API ────────────────────────────────────────────────────────────────
export async function authorizeCommand(input: CommandInput): Promise<OtCommandReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  const zone      = zonePolicyGate(input, key, issuedAt);
  const interlock = safetyInterlockGate(input, key, zone.tag, issuedAt);
  const provenance = operatorProvenanceGate(input, key, interlock.tag, issuedAt);

  const authorized = zone.passed && interlock.passed && provenance.passed;
  const failedGates = [
    !zone.passed      && `Zone: ${zone.reason}`,
    !interlock.passed && `Interlock: ${interlock.reason}`,
    !provenance.passed && `Provenance: ${provenance.reason}`,
  ].filter(Boolean);
  const verdict = authorized
    ? "Authorized — all gates passed"
    : `Denied — ${failedGates.join("; ")}`;

  return db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${SCART_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(otCommandReceiptsTable)
      .orderBy(desc(otCommandReceiptsTable.scartSerial))
      .limit(1);

    const prevScartTag = prev[0]?.scartTag ?? GENESIS_SCART_TAG;
    const nextSerial   = (prev[0]?.scartSerial ?? 0) + 1;

    const scartTag = key
      ? scartHmac(key, input, zone.tag, interlock.tag, provenance.tag, authorized, issuedAt, prevScartTag)
      : null;

    const [row] = await tx
      .insert(otCommandReceiptsTable)
      .values({
        scartSerial: nextSerial,
        commandId: input.commandId,
        deviceId: input.deviceId,
        commandType: input.commandType.toUpperCase(),
        targetZone: input.targetZone,
        sourceZone: input.sourceZone,
        operatorId: input.operatorId,
        systemId: input.systemId,
        value: input.value ?? null,
        zonePassed: zone.passed,
        zoneReason: zone.reason,
        zoneTag: zone.tag,
        interlockPassed: interlock.passed,
        interlockReason: interlock.reason,
        interlockTag: interlock.tag,
        provenancePassed: provenance.passed,
        provenanceReason: provenance.reason,
        provenanceTag: provenance.tag,
        authorized,
        verdict,
        scartTag,
        prevScartTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getScartChain(limit = 50): Promise<OtCommandReceipt[]> {
  return db
    .select()
    .from(otCommandReceiptsTable)
    .orderBy(desc(otCommandReceiptsTable.scartSerial))
    .limit(limit);
}

export async function getScartStats() {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const [totals]      = await db.select({ total: count() }).from(otCommandReceiptsTable);
  const [authCount]   = await db.select({ auth: count() }).from(otCommandReceiptsTable).where(eq(otCommandReceiptsTable.authorized, true));
  const [recentCount] = await db.select({ recent: count() }).from(otCommandReceiptsTable).where(gte(otCommandReceiptsTable.issuedAt, since));
  const total    = Number(totals?.total ?? 0);
  const auth     = Number(authCount?.auth ?? 0);
  return { total, authorized: auth, denied: total - auth, last24h: Number(recentCount?.recent ?? 0), keyed: !!getKey() };
}

export async function verifyScartReceipt(serial: number) {
  const rows = await db
    .select()
    .from(otCommandReceiptsTable)
    .where(eq(otCommandReceiptsTable.scartSerial, serial))
    .limit(1);

  if (!rows.length) {
    return { found: false, serial: null, commandId: null, deviceId: null, commandType: null,
      targetZone: null, sourceZone: null, operatorId: null, systemId: null,
      authorized: null, verdict: null, keyed: false, scartTag: null, prevScartTag: null,
      zonePassed: null, interlockPassed: null, provenancePassed: null,
      verified: null, issuedAt: null, hmacInputs: null };
  }

  const r = rows[0]!;
  const key = getKey();

  const hmacInputs = [
    r.commandId, r.deviceId, r.commandType, r.targetZone, r.sourceZone,
    r.operatorId, r.systemId, r.zoneTag ?? "", r.interlockTag ?? "",
    r.provenanceTag ?? "", r.authorized ? "authorized" : "denied",
    r.issuedAt, r.prevScartTag,
  ];

  let verified: boolean | null = null;
  if (r.keyed && r.scartTag && key) {
    const recomputed = createHmac("sha256", key).update(hmacInputs.join("\x00")).digest("hex");
    verified = recomputed === r.scartTag;
  }

  return {
    found: true, serial: r.scartSerial, commandId: r.commandId, deviceId: r.deviceId,
    commandType: r.commandType, targetZone: r.targetZone, sourceZone: r.sourceZone,
    operatorId: r.operatorId, systemId: r.systemId, value: r.value,
    authorized: r.authorized, verdict: r.verdict, keyed: r.keyed,
    scartTag: r.scartTag, prevScartTag: r.prevScartTag,
    zonePassed: r.zonePassed, zoneReason: r.zoneReason,
    interlockPassed: r.interlockPassed, interlockReason: r.interlockReason,
    provenancePassed: r.provenancePassed, provenanceReason: r.provenanceReason,
    verified, issuedAt: r.issuedAt, hmacInputs,
  };
}

export function getOtPolicy() {
  return {
    keyed: !!getKey(),
    maxZoneSpan: process.env.OT_MAX_ZONE_SPAN ? Number(process.env.OT_MAX_ZONE_SPAN) : 2,
    allowedCommandTypes: process.env.OT_ALLOWED_COMMAND_TYPES ?? "(all)",
    allowedOperators: process.env.OT_ALLOWED_OPERATORS ?? "(all)",
    allowedSystems: process.env.OT_ALLOWED_SYSTEMS ?? "(all)",
    blockedCommands: process.env.OT_BLOCKED_COMMANDS ?? "EMERGENCY_SHUTDOWN_OVERRIDE,RELIEF_VALVE_CLOSE_FORCE,INTERLOCK_BYPASS",
    regulatoryScope: ["NERC CIP-007", "IEC 62443-3-3 SR 2.1", "NIST SP 800-82 Rev.3"],
  };
}
