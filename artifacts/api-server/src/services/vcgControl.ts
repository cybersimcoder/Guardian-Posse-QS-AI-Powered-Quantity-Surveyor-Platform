/**
 * VCG operational control plane.
 *
 * This is deliberately separate from the trade receipt chain. A receipt proves
 * what was evaluated; this state controls whether new evaluations may enter the
 * gate at all.
 */

import { pool } from "@workspace/db";

export type VcgMode = "demo" | "paper" | "live";

export interface VcgControlState {
  mode: VcgMode;
  killSwitch: boolean;
  killReason: string | null;
  updatedBy: string | null;
  updatedAt: string;
}

export interface VcgReadiness {
  mode: VcgMode;
  killSwitch: boolean;
  killReason: string | null;
  updatedBy: string | null;
  updatedAt: string;
  acceptingSignals: boolean;
  blockers: string[];
  checks: {
    receiptKey: boolean;
    symbolAllowlist: boolean;
    strategyAllowlist: boolean;
    quantityLimit: boolean;
    notionalLimit: boolean;
    confidenceFloor: boolean;
    signalAgeLimit: boolean;
  };
  policy: {
    allowedSymbols: string[] | null;
    allowedStrategies: string[] | null;
    maxQty: number | null;
    maxNotional: number | null;
    minConfidence: number;
    maxSignalAgeMs: number | null;
  };
}

const DEFAULT_MODE: VcgMode = "demo";

function configuredMode(): VcgMode {
  const raw = (process.env.VCG_MODE ?? DEFAULT_MODE).trim().toLowerCase();
  return raw === "live" || raw === "paper" || raw === "demo" ? raw : DEFAULT_MODE;
}

function parseList(raw: string | undefined): string[] | null {
  const values = (raw ?? "")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean);
  return values.length ? values : null;
}

function positiveNumber(raw: string | undefined): number | null {
  if (!raw?.trim()) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function boundedConfidence(raw: string | undefined): number | null {
  if (!raw?.trim()) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 && value <= 1 ? value : null;
}

let tableReady: Promise<void> | null = null;

export function ensureVcgControlTable(): Promise<void> {
  if (!tableReady) {
    tableReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS vcg_control_state (
          id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
          mode TEXT NOT NULL DEFAULT 'demo' CHECK (mode IN ('demo', 'paper', 'live')),
          kill_switch BOOLEAN NOT NULL DEFAULT FALSE,
          kill_reason TEXT,
          updated_by TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await pool.query(`
        INSERT INTO vcg_control_state (id, mode)
        VALUES (1, $1)
        ON CONFLICT (id) DO NOTHING
      `, [configuredMode()]);
    })()
      .then(() => undefined)
      .catch(error => {
        tableReady = null;
        throw error;
      });
  }
  return tableReady!;
}

export async function getVcgControlState(): Promise<VcgControlState> {
  await ensureVcgControlTable();
  const result = await pool.query<{
    mode: VcgMode;
    kill_switch: boolean;
    kill_reason: string | null;
    updated_by: string | null;
    updated_at: Date | string;
  }>(`
    SELECT mode, kill_switch, kill_reason, updated_by, updated_at
    FROM vcg_control_state
    WHERE id = 1
  `);

  const row = result.rows[0];
  if (!row) {
    throw new Error("VCG control state is unavailable");
  }

  return {
    mode: row.mode,
    killSwitch: row.kill_switch,
    killReason: row.kill_reason,
    updatedBy: row.updated_by,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function setVcgMode(mode: VcgMode, updatedBy: string): Promise<VcgControlState> {
  await ensureVcgControlTable();
  await pool.query(
    `UPDATE vcg_control_state SET mode = $1, updated_by = $2, updated_at = NOW() WHERE id = 1`,
    [mode, updatedBy],
  );
  return getVcgControlState();
}

export async function setVcgKillSwitch(
  engaged: boolean,
  reason: string | null,
  updatedBy: string,
): Promise<VcgControlState> {
  await ensureVcgControlTable();
  await pool.query(
    `UPDATE vcg_control_state
     SET kill_switch = $1, kill_reason = $2, updated_by = $3, updated_at = NOW()
     WHERE id = 1`,
    [engaged, engaged ? reason : null, updatedBy],
  );
  return getVcgControlState();
}

export async function getVcgReadiness(): Promise<VcgReadiness> {
  const state = await getVcgControlState();
  const checks = {
    receiptKey: (process.env.VCG_RECEIPT_KEY?.length ?? 0) >= 32,
    symbolAllowlist: !!parseList(process.env.VCG_ALLOWED_SYMBOLS),
    strategyAllowlist: !!parseList(process.env.VCG_ALLOWED_STRATEGIES),
    quantityLimit: positiveNumber(process.env.VCG_MAX_QTY) !== null,
    notionalLimit: positiveNumber(process.env.VCG_MAX_NOTIONAL) !== null,
    confidenceFloor: boundedConfidence(process.env.VCG_MIN_CONFIDENCE) !== null,
    signalAgeLimit: positiveNumber(process.env.VCG_MAX_SIGNAL_AGE_MS) !== null,
  };

  const policy = {
    allowedSymbols: parseList(process.env.VCG_ALLOWED_SYMBOLS),
    allowedStrategies: parseList(process.env.VCG_ALLOWED_STRATEGIES),
    maxQty: positiveNumber(process.env.VCG_MAX_QTY),
    maxNotional: positiveNumber(process.env.VCG_MAX_NOTIONAL),
    minConfidence: Number(process.env.VCG_MIN_CONFIDENCE ?? 0),
    maxSignalAgeMs: positiveNumber(process.env.VCG_MAX_SIGNAL_AGE_MS),
  };

  const blockers: string[] = [];
  if (state.killSwitch) blockers.push("Emergency kill switch is engaged");
  if (state.mode === "live") {
    if (!checks.receiptKey) blockers.push("VCG_RECEIPT_KEY is not configured");
    if (!checks.symbolAllowlist) blockers.push("VCG_ALLOWED_SYMBOLS is not configured");
    if (!checks.strategyAllowlist) blockers.push("VCG_ALLOWED_STRATEGIES is not configured");
    if (!checks.quantityLimit) blockers.push("VCG_MAX_QTY is not configured");
    if (!checks.notionalLimit) blockers.push("VCG_MAX_NOTIONAL is not configured");
    if (!checks.confidenceFloor) blockers.push("VCG_MIN_CONFIDENCE must be between 0 and 1");
    if (!checks.signalAgeLimit) blockers.push("VCG_MAX_SIGNAL_AGE_MS is not configured");
  }

  return {
    ...state,
    acceptingSignals: blockers.length === 0,
    blockers,
    checks,
    policy,
  };
}