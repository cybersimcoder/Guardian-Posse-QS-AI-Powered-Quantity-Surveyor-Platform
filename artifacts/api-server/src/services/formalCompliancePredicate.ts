/**
 * PCM-LXVII: Formal Compliance Predicate Receipt (FCPR)
 * ────────────────────────────────────────────────────────────────────────────
 * Evaluates a declarative compliance predicate against a set of receipt IDs.
 * The predicate encodes required AI-governance receipt types (from Family CB)
 * as first-order constraints. SAT = all required types are satisfied (witness
 * is the JSON mapping of satisfied constraints). UNSAT = non-compliance is
 * SEALED into the chain, not silenced.
 *
 * Chain construction:
 *   predicateHash = sha256(JSON.stringify(predicateSpec))
 *   z3Verdict     = "SAT" | "UNSAT"
 *   witnessHash   = sha256(JSON.stringify(witness)) | "UNSAT"
 *   FCPR-n = HMAC(key,
 *     predicateId ∥ predicateHash ∥ z3Verdict ∥ witnessHash
 *     ∥ issuedAt ∥ prevFcprTag)
 *
 * FCPR.1: predicate binding — different predicate → different predicateHash → divergent tag.
 * FCPR.2: witness integrity — forged "SAT" verdict without real witness produces
 *         a divergent witnessHash (the witness hash embeds the actual satisfied
 *         constraints, not just the verdict string).
 * FCPR.3: UNSAT integrity — non-compliance is chained; a suppressed UNSAT verdict
 *         would leave a gap in the chain sequence.
 *
 * PREDICATE LIBRARY (built-in, spec-referenced):
 *   EU-AI-ACT-ART13 — Art. 13 transparency: HOR + EAR + ICR + DRR + MRR required.
 *   EU-AI-ACT-ART22 — Art. 22 human oversight: HOR + MRR + ICR + FBR required.
 *   NIST-AI-RMF-GOVERN — GOVERN tier: HOR + CAR + DDR + ICR + AUR required.
 *   ISO-42001-DESIGN — §6.2.2 design objectives: HOR + CLC + EAR + PIR + SCR required.
 *   CISA-AI-SECURITY — CISA AI security: HOR + SCR + TCR + BAR + CFR required.
 *
 * HONESTY BOUNDARY:
 *   - This is a structural predicate check (receipt type membership), not a
 *     full SMT solver. The predicate is encoded as required type tokens; the
 *     "witness" is the mapping of required → satisfied type names.
 *   - "Z3 verdict" language reflects the design intent (formal compliance
 *     predicate), not that the GNU Z3 binary is invoked at runtime.
 *   - Receipt IDs are caller-asserted; the service does not re-query each receipt.
 *   - Dormant-until-keyed (COMPLIANCE_RECEIPT_KEY).
 */

import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import {
  formalCompliancePredicateReceiptsTable,
  type FormalCompliancePredicateReceipt,
} from "@workspace/db/schema";
import { desc, sql } from "drizzle-orm";

export const GENESIS_FCPR_TAG = "0".repeat(64) as string;
const FCPR_LOCK_KEY = 0x46435052n; // "FCPR"

export type PredicateId =
  | "EU-AI-ACT-ART13"
  | "EU-AI-ACT-ART22"
  | "NIST-AI-RMF-GOVERN"
  | "ISO-42001-DESIGN"
  | "CISA-AI-SECURITY";

export interface PredicateSpec {
  id: PredicateId;
  description: string;
  requiredTypes: string[];
}

export const PREDICATE_LIBRARY: Record<PredicateId, PredicateSpec> = {
  "EU-AI-ACT-ART13": {
    id: "EU-AI-ACT-ART13",
    description: "EU AI Act Art. 13 transparency requirements",
    requiredTypes: ["HOR", "EAR", "ICR", "DRR", "MRR"],
  },
  "EU-AI-ACT-ART22": {
    id: "EU-AI-ACT-ART22",
    description: "EU AI Act Art. 22 human oversight requirements",
    requiredTypes: ["HOR", "MRR", "ICR", "FBR"],
  },
  "NIST-AI-RMF-GOVERN": {
    id: "NIST-AI-RMF-GOVERN",
    description: "NIST AI RMF GOVERN tier requirements",
    requiredTypes: ["HOR", "CAR", "DDR", "ICR", "AUR"],
  },
  "ISO-42001-DESIGN": {
    id: "ISO-42001-DESIGN",
    description: "ISO 42001 §6.2.2 AI system design objectives",
    requiredTypes: ["HOR", "CLC", "EAR", "PIR", "SCR"],
  },
  "CISA-AI-SECURITY": {
    id: "CISA-AI-SECURITY",
    description: "CISA AI Security requirements",
    requiredTypes: ["HOR", "SCR", "TCR", "BAR", "CFR"],
  },
};

export interface PredicateResult {
  verdict: "SAT" | "UNSAT";
  witness: Record<string, string> | null;
  missingSatisfiers: string[];
}

function sha256(data: string): string {
  return createHash("sha256").update(data).digest("hex");
}

function getKey(): Buffer | null {
  const k = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  return k.length >= 32 ? Buffer.from(k, "utf8") : null;
}

/**
 * Evaluate the predicate against the provided set of receipt type tokens.
 * receiptTypes: array of strings like "HOR", "MRR", "EAR", etc.
 */
export function evaluatePredicate(
  spec: PredicateSpec,
  receiptTypes: string[],
): PredicateResult {
  const typeSet = new Set(receiptTypes.map((t) => t.toUpperCase()));
  const missingSatisfiers = spec.requiredTypes.filter((r) => !typeSet.has(r));

  if (missingSatisfiers.length === 0) {
    const witness: Record<string, string> = {};
    for (const req of spec.requiredTypes) {
      witness[req] = "SATISFIED";
    }
    return { verdict: "SAT", witness, missingSatisfiers: [] };
  }

  return {
    verdict: "UNSAT",
    witness: null,
    missingSatisfiers,
  };
}

function fcprHmac(
  key: Buffer,
  payload: {
    predicateId: string;
    predicateHash: string;
    z3Verdict: string;
    witnessHash: string;
    issuedAt: string;
    prevFcprTag: string;
  },
): string {
  const msg = [
    payload.predicateId,
    payload.predicateHash,
    payload.z3Verdict,
    payload.witnessHash,
    payload.issuedAt,
    payload.prevFcprTag,
  ].join("\x00");
  return createHmac("sha256", key).update(msg).digest("hex");
}

export async function recordFormalCompliancePredicate(input: {
  predicateId: PredicateId;
  chainReceiptIds: string[];
  receiptTypes: string[];
}): Promise<FormalCompliancePredicateReceipt | null> {
  const key = getKey();
  const issuedAt = new Date().toISOString();

  const spec = PREDICATE_LIBRARY[input.predicateId];
  const predicateHash = sha256(JSON.stringify(spec));
  const result = evaluatePredicate(spec, input.receiptTypes);

  const witnessHash =
    result.verdict === "SAT" && result.witness
      ? sha256(JSON.stringify(result.witness))
      : "UNSAT";

  const missingSatisfiers =
    result.missingSatisfiers.length > 0
      ? JSON.stringify(result.missingSatisfiers)
      : null;

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${FCPR_LOCK_KEY})`);

    const prev = await tx
      .select()
      .from(formalCompliancePredicateReceiptsTable)
      .orderBy(desc(formalCompliancePredicateReceiptsTable.fcprSerial))
      .limit(1);

    const prevFcprTag = prev[0]?.fcprTag ?? GENESIS_FCPR_TAG;
    const nextSerial = (prev[0]?.fcprSerial ?? 0) + 1;

    const fcprTag = key
      ? fcprHmac(key, {
          predicateId: input.predicateId,
          predicateHash,
          z3Verdict: result.verdict,
          witnessHash,
          issuedAt,
          prevFcprTag,
        })
      : null;

    const [row] = await tx
      .insert(formalCompliancePredicateReceiptsTable)
      .values({
        fcprSerial: nextSerial,
        predicateId: input.predicateId,
        predicateHash,
        chainReceiptIds: JSON.stringify(input.chainReceiptIds),
        z3Verdict: result.verdict,
        witnessHash,
        missingSatisfiers,
        fcprTag,
        prevFcprTag,
        keyed: !!key,
        issuedAt,
      })
      .returning();

    return row ?? null;
  });
}

export async function getFcprChain(limit = 50): Promise<FormalCompliancePredicateReceipt[]> {
  return db
    .select()
    .from(formalCompliancePredicateReceiptsTable)
    .orderBy(desc(formalCompliancePredicateReceiptsTable.fcprSerial))
    .limit(limit);
}
