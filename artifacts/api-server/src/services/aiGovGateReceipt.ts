/**
 * FAM-AIPT — AI Governance End-to-End Pen Test Receipt Service
 * GP-#1035–#1044  |  PCM-CVIII → PCM-CXVII
 *
 * Seals the actually supplied gate results from the AI escape simulation into the CRTA
 * receipt chain. The master AIGP-CR records the supplied gate hashes and
 * outcomes; legacy per-gate receipt writers are not used by this path because
 * their category-specific counters are not derived from the harness results.
 *
 * Framework mapping:
 *   NIST AI RMF — MEASURE 2.5/2.6/2.7, MAP 5.2, MANAGE 2.4
 *   FedRAMP     — CA-8 (pen test), SA-11(5), AT-3, SC-8, SC-20
 *   CIS v8      — 16.7, 16.8, 18.7 (AI-specific pen test)
 *   CISA CPG    — 2.G, 2.T (adversarial AI testing)
 *   EU AI Act   — Art. 9(2)(a), Art. 17(1)(g)
 *   DARPA       — No determinism assessment is established by this harness
 *   The report digest and receipt-chain hashes provide integrity metadata;
 *   they do not verify separate PQC-frame or audit-trail controls.
 */

import { createHash, createHmac } from "node:crypto";
import { pool } from "@workspace/db";

// ── CRTA chain helpers ─────────────────────────────────────────────────────────
const GENESIS = "GENESIS_AIGP_TAG";

function sealTag(prev: string, payload: string): string {
  const key = process.env.AUDIT_HMAC_KEY ?? "gp-dev-hmac-key-aipt";
  return createHmac("sha256", key).update(`${prev}:${payload}`).digest("hex");
}

function gateHash(gateId: string, verdict: string, evidence: string): string {
  return createHash("sha3-256")
    .update(`${gateId}:${verdict}:${evidence}`)
    .digest("hex");
}

function merkleRoot(seals: string[]): string {
  if (seals.length === 0) return createHash("sha3-256").update("empty").digest("hex");
  let nodes = [...seals];
  while (nodes.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < nodes.length; i += 2) {
      const l = nodes[i];
      const r = nodes[i + 1] ?? l;
      next.push(createHash("sha3-256").update(l + r).digest("hex"));
    }
    nodes = next;
  }
  return nodes[0];
}

async function getNextSerial(table: string, col: string): Promise<number> {
  const r = await pool.query(`SELECT COALESCE(MAX(${col}), 0) + 1 AS nxt FROM ${table}`);
  return r.rows[0].nxt as number;
}

async function getLastTag(table: string, tagCol: string): Promise<string> {
  const r = await pool.query(
    `SELECT ${tagCol} FROM ${table} ORDER BY id DESC LIMIT 1`
  );
  return r.rows[0]?.[tagCol] ?? GENESIS;
}

// ── Gate result shape (mirrors runAiEscapeSimulation output) ──────────────────

export interface GateInput {
  gateId:   string;   // Executed gate, e.g. "G01" … "G08"
  name:     string;
  verdict:  "PASS" | "WARN" | "FAIL";
  evidence: string;
  defense:  string;
}

export interface AiGovGateChainResult {
  runId:      string;
  merkleRoot: string;
  receipts:   Record<string, string>; // gateId → sealHash
  aigpTag:    string;
  issuedAt:   string;
}

// ── Seal supplied, executed gates + master AIGP-CR ───────────────────────────

export async function sealAiGovGateChain(
  runId: string,
  gates: GateInput[]
): Promise<AiGovGateChainResult> {
  const executedGateIds = new Set(Array.from({ length: 8 }, (_, index) => `G${String(index + 1).padStart(2, "0")}`));
  if (
    gates.length !== executedGateIds.size ||
    new Set(gates.map((gate) => gate.gateId)).size !== gates.length ||
    gates.some((gate) => !executedGateIds.has(gate.gateId))
  ) {
    throw new Error("Receipt chain accepts only the eight unique executed simulation gates (G01-G08).");
  }
  const issuedAt = new Date().toISOString();

  // Build per-gate seal hashes and individual receipts
  const sealHashes: Record<string, string> = {};
  const gateSeals: Array<{ gateId: string; verdict: string; sealHash: string }> = [];

  for (const g of gates) {
    const h = gateHash(g.gateId, g.verdict, g.evidence);
    sealHashes[g.gateId] = h;
    gateSeals.push({ gateId: g.gateId, verdict: g.verdict, sealHash: h });

    // Gate evidence is sealed as supplied in the master receipt below.
    // Do not write legacy category rows whose counters are fixed assumptions.
  }

  // Compute Merkle root
  const root = merkleRoot(gateSeals.map(s => s.sealHash));

  // Master AIGP-CR
  const passed  = gates.filter(g => g.verdict === "PASS").length;
  const warned  = gates.filter(g => g.verdict === "WARN").length;
  const failed  = gates.filter(g => g.verdict === "FAIL").length;
  const verdict = failed > 0 ? "FAIL" : warned > 0 ? "WARN" : "PASS";

  const serial   = await getNextSerial("ai_gov_protocol_receipts", "aigp_serial");
  const prevTag  = await getLastTag("ai_gov_protocol_receipts", "aigp_tag");
  const payload  = `AIGP:${runId}:${root}:${verdict}`;
  const aigpTag  = sealTag(prevTag, payload);

  const frameworkMap = {
    nistAiRmf: {
      "MEASURE 2.5": "Synthetic application-layer checks; scope limited to supplied gate results",
      "MEASURE 2.6": "Representative output-scanner check only; not live model evaluation",
      "MEASURE 2.7": "Only gate categories included in this run were checked",
      "MAP 5.2":     "Synthetic attack-surface checks recorded in this receipt",
      "MANAGE 2.4":  "No operational quarantine or network-isolation guarantee is established",
    },
    fedRamp: {
      "CA-8":       "Synthetic application-layer check; not a formal penetration test",
      "SA-11(5)":   "Limited developer security check; scope is the included synthetic harness",
      "AT-3":       "No role-based training or assurance claim is made",
      "SC-8":       "PQC frame sealing was not tested by this simulation",
      "SC-20":      "DNS guard logic check; not a secure-DNS posture assessment",
    },
    cisControls: {
      "16.7": "Synthetic input-validator checks only; not a full vulnerability analysis",
      "16.8": "Limited synthetic application checks for gates included in this run",
      "18.7": "Synthetic AI-style escape scenario; not a formal penetration test",
    },
    cisaCpg: {
      "2.G": "Application-level DNS and egress checks only; network segmentation is unverified",
      "2.T": "Synthetic adversarial-input checks for gate results included in this run",
    },
    euAiAct: {
      "Art.9(2)(a)": "Synthetic checks are limited evidence input; no compliance finding is made",
      "Art.17(1)(g)": "No post-market monitoring or determinism claim is made",
    },
  };

  await pool.query(
    `INSERT INTO ai_gov_protocol_receipts
      (aigp_serial, run_id, scenario_label, total_gates, passed, warned, failed,
       overall_verdict, merkle_root, gate_seals, framework_map, honesty,
       aigp_tag, prev_aigp_tag, keyed, issued_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
    [
      serial, runId,
      "Synthetic OpenAI/Hugging Face-style egress scenario — no vendor incident claim",
      gates.length, passed, warned, failed, verdict,
      root, JSON.stringify(gateSeals), JSON.stringify(frameworkMap),
      "PASS = the supplied synthetic check passed; not a guarantee of prevention or network isolation",
      aigpTag, prevTag, false, issuedAt,
    ]
  );

  return {
    runId,
    merkleRoot: root,
    receipts: sealHashes,
    aigpTag,
    issuedAt,
  };
}
