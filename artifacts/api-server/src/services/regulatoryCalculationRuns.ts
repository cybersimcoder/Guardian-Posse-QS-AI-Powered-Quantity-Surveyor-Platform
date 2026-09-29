import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db, regulatoryCalculationRunsTable } from "@workspace/db";
import { CreateDcglRegulatoryCalculationRunBody } from "@workspace/api-zod";

export const DCGL_CALCULATION_VERSION = "dcgl-area-scaled-screening/v1";
export const DCGL_SCREENING_STATUS = "SCREENING_ONLY_NOT_RELEASE_AUTHORIZATION" as const;

const SHA256_RE = /^[a-f0-9]{64}$/;
const PLACEHOLDER_RE = /^(?:n\/?a|none|unknown|not\s+(?:provided|available|applicable|approved)|pending|todo|tbd|example|placeholder|-)$/i;

function createDcglRequestSchema() {
  return CreateDcglRegulatoryCalculationRunBody.extend({
    input: CreateDcglRegulatoryCalculationRunBody.shape.input.strict(),
  }).strict();
}

export const dcglRequestSchema = createDcglRequestSchema();
export type DcglRunInput = typeof dcglRequestSchema._output;

export interface DcglRunRecord {
  runId: string;
  actorEmail: string;
  idempotencyKey: string;
  calculationVersion: string;
  status: typeof DCGL_SCREENING_STATUS;
  contextCanonical: string;
  inputCanonical: string;
  outputCanonical: string;
  contextHash: string;
  inputHash: string;
  outputHash: string;
  requestHash: string;
  receiptDigest: string;
  createdAt: Date;
}

export interface DcglRunStore {
  insertOrGet(record: DcglRunRecord): Promise<{ record: DcglRunRecord; idempotent: boolean }>;
  listOwner(actorEmail: string, limit: number): Promise<DcglRunRecord[]>;
  getOwner(actorEmail: string, runId: string): Promise<DcglRunRecord | null>;
}

export class DcglRunConflictError extends Error {
  constructor() {
    super("Idempotency key was already used for a different DCGL run.");
    this.name = "DcglRunConflictError";
  }
}

export class DcglRunIntegrityError extends Error {
  constructor() {
    super("Stored DCGL run failed its integrity check.");
    this.name = "DcglRunIntegrityError";
  }
}

export class DcglRunValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DcglRunValidationError";
  }
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map((key) =>
    `${JSON.stringify(key)}:${canonicalJson(record[key])}`,
  ).join(",")}}`;
}

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function requireMeaningfulOperatorText(value: string, field: string): void {
  const trimmed = value.trim();
  if (!trimmed || PLACEHOLDER_RE.test(trimmed) || trimmed.length < 3) {
    throw new DcglRunValidationError(`${field} must be a meaningful operator-supplied value.`);
  }
}

function validateSourceAndBasis(input: DcglRunInput): void {
  requireMeaningfulOperatorText(input.siteLabel, "siteLabel");
  requireMeaningfulOperatorText(input.surveyUnitLabel, "surveyUnitLabel");
  requireMeaningfulOperatorText(input.regulationEditionOrAsOf, "regulationEditionOrAsOf");
  requireMeaningfulOperatorText(input.applicabilityRationale, "applicabilityRationale");
  requireMeaningfulOperatorText(input.selectedCalculatorRationale, "selectedCalculatorRationale");
  requireMeaningfulOperatorText(input.siteBasisDocumentRef, "siteBasisDocumentRef");
  requireMeaningfulOperatorText(input.siteBasisApprovalAssertion, "siteBasisApprovalAssertion");
  if (/^\s*data:/i.test(input.siteBasisDocumentRef)) {
    throw new DcglRunValidationError("siteBasisDocumentRef must identify a document, not contain document bytes.");
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,79}$/.test(input.input.isotopeId)) {
    throw new DcglRunValidationError("input.isotopeId must be an isotope identifier or the calculator's custom identifier.");
  }
  if (input.input.isotopeId === "H-3" && input.input.method !== "lsc") {
    throw new DcglRunValidationError("H-3 screening requires the LSC method.");
  }
  for (const [name, value] of Object.entries({
    measuredDpm: input.input.measuredDpm,
    dcglW: input.input.dcglW,
    areaCm2: input.input.areaCm2,
  })) {
    if (!Number.isFinite(value)) throw new DcglRunValidationError(`${name} must be finite.`);
  }
}

function calculateScreening(input: DcglRunInput["input"]) {
  const scaledDcglDpm = input.dcglW * (input.areaCm2 / 100);
  if (!Number.isFinite(scaledDcglDpm) || scaledDcglDpm <= 0) {
    throw new DcglRunValidationError("Area-scaled DCGL_W must be a finite positive value.");
  }
  const ratioPercent = (input.measuredDpm / scaledDcglDpm) * 100;
  if (!Number.isFinite(ratioPercent)) throw new DcglRunValidationError("Screening comparison ratio must be finite.");
  return {
    measuredDpm: input.measuredDpm,
    dcglWDpmPer100Cm2: input.dcglW,
    areaCm2: input.areaCm2,
    scaledDcglDpm,
    ratioPercent,
    differenceFromScreeningValueDpm: input.measuredDpm - scaledDcglDpm,
    comparison: input.measuredDpm <= scaledDcglDpm ? "AT_OR_BELOW_SCREENING_VALUE" : "ABOVE_SCREENING_VALUE",
    interpretation: "SCREENING_ONLY_NOT_RELEASE_AUTHORIZATION",
    caveat: "This point comparison does not establish regulatory compliance, dose, statistical survey-unit status, or release authorization.",
  };
}

export function prepareDcglRun(
  actorEmail: string,
  request: DcglRunInput,
  now = new Date(),
): DcglRunRecord {
  validateSourceAndBasis(request);
  const normalizedActor = actorEmail.trim().toLowerCase();
  if (!normalizedActor) throw new DcglRunValidationError("Verified session identity is required.");

  // Citations are fixed server-side; the caller can provide edition/as-of
  // labels, but neither cited source document is fetched or validated here.
  const context = {
    siteLabel: request.siteLabel,
    surveyUnitLabel: request.surveyUnitLabel,
    regulation: {
      citationText: "10 CFR 20.1402 — Radiological criteria for unrestricted use",
      role: "release criterion; not a DCGL_W derivation",
      editionOrAsOf: request.regulationEditionOrAsOf,
      sourceDocumentFetched: false,
    },
    guidance: {
      citationText: "NUREG-1757, Volume 2, Revision 2",
      role: "NRC decommissioning guidance; guidance, not law",
      sourceDocumentFetched: false,
    },
    applicabilityRationale: request.applicabilityRationale,
    selectedCalculatorRationale: request.selectedCalculatorRationale,
    siteBasis: {
      documentReference: request.siteBasisDocumentRef,
      approvalAssertion: request.siteBasisApprovalAssertion,
      approvalVerification: "operator-declared-not-verified",
      documentBytesStored: false,
    },
    recordLimitations: [
      "No project or tenant authorization is inferred from caller-supplied labels.",
      "The site basis reference and approval assertion are not independently verified.",
      "The API records a screening calculation and does not determine regulatory compliance or authorize release.",
      "The receipt digest is an unsigned SHA-256 integrity digest, not a digital signature.",
    ],
  };
  const input = {
    isotopeId: request.input.isotopeId,
    method: request.input.method,
    measuredDpm: request.input.measuredDpm,
    dcglW: request.input.dcglW,
    dcglWUnit: "dpm/100 cm2",
    areaCm2: request.input.areaCm2,
  };
  const output = calculateScreening(request.input);
  const contextCanonical = canonicalJson(context);
  const inputCanonical = canonicalJson(input);
  const outputCanonical = canonicalJson(output);
  const contextHash = sha256(contextCanonical);
  const inputHash = sha256(inputCanonical);
  const outputHash = sha256(outputCanonical);
  const requestHash = sha256(canonicalJson({ calculationVersion: DCGL_CALCULATION_VERSION, context, input }));
  const runId = randomUUID();
  const createdAt = new Date(now.getTime());
  const receiptDigest = sha256(canonicalJson({
    domain: "gp/dcgl-regulatory-calculation-run/v1",
    runId,
    actorEmail: normalizedActor,
    calculationVersion: DCGL_CALCULATION_VERSION,
    status: DCGL_SCREENING_STATUS,
    contextHash,
    inputHash,
    outputHash,
    createdAt: createdAt.toISOString(),
  }));
  return {
    runId,
    actorEmail: normalizedActor,
    idempotencyKey: request.idempotencyKey,
    calculationVersion: DCGL_CALCULATION_VERSION,
    status: DCGL_SCREENING_STATUS,
    contextCanonical,
    inputCanonical,
    outputCanonical,
    contextHash,
    inputHash,
    outputHash,
    requestHash,
    receiptDigest,
    createdAt,
  };
}

function decodeCanonicalJson(value: string): unknown {
  const parsed: unknown = JSON.parse(value);
  if (canonicalJson(parsed) !== value) throw new DcglRunIntegrityError();
  return parsed;
}

export function verifyDcglRunRecord(record: DcglRunRecord): boolean {
  try {
    const context = decodeCanonicalJson(record.contextCanonical);
    const input = decodeCanonicalJson(record.inputCanonical);
    const output = decodeCanonicalJson(record.outputCanonical);
    if (
      !SHA256_RE.test(record.contextHash) ||
      !SHA256_RE.test(record.inputHash) ||
      !SHA256_RE.test(record.outputHash) ||
      !SHA256_RE.test(record.requestHash) ||
      !SHA256_RE.test(record.receiptDigest) ||
      sha256(record.contextCanonical) !== record.contextHash ||
      sha256(record.inputCanonical) !== record.inputHash ||
      sha256(record.outputCanonical) !== record.outputHash ||
      sha256(canonicalJson({ calculationVersion: record.calculationVersion, context, input })) !== record.requestHash
    ) return false;
    const expectedReceipt = sha256(canonicalJson({
      domain: "gp/dcgl-regulatory-calculation-run/v1",
      runId: record.runId,
      actorEmail: record.actorEmail,
      calculationVersion: record.calculationVersion,
      status: record.status,
      contextHash: record.contextHash,
      inputHash: record.inputHash,
      outputHash: record.outputHash,
      createdAt: record.createdAt.toISOString(),
    }));
    return expectedReceipt === record.receiptDigest;
  } catch {
    return false;
  }
}

export function toDcglRunResponse(record: DcglRunRecord) {
  if (!verifyDcglRunRecord(record)) throw new DcglRunIntegrityError();
  return {
    runId: record.runId,
    actorEmail: record.actorEmail,
    createdAt: record.createdAt,
    status: record.status,
    calculationVersion: record.calculationVersion,
    context: decodeCanonicalJson(record.contextCanonical),
    input: decodeCanonicalJson(record.inputCanonical),
    output: decodeCanonicalJson(record.outputCanonical),
    inputHash: record.inputHash,
    outputHash: record.outputHash,
    contextHash: record.contextHash,
    receiptDigest: record.receiptDigest,
  };
}

function mapRow(row: typeof regulatoryCalculationRunsTable.$inferSelect): DcglRunRecord {
  return {
    ...row,
    status: row.status as typeof DCGL_SCREENING_STATUS,
  };
}

export const dcglRunStore: DcglRunStore = {
  async insertOrGet(record) {
    return db.transaction(async (tx) => {
      const [inserted] = await tx.insert(regulatoryCalculationRunsTable)
        .values(record)
        .onConflictDoNothing({
          target: [
            regulatoryCalculationRunsTable.actorEmail,
            regulatoryCalculationRunsTable.idempotencyKey,
          ],
        })
        .returning();
      if (inserted) return { record: mapRow(inserted), idempotent: false };

      const [existing] = await tx.select().from(regulatoryCalculationRunsTable).where(and(
        eq(regulatoryCalculationRunsTable.actorEmail, record.actorEmail),
        eq(regulatoryCalculationRunsTable.idempotencyKey, record.idempotencyKey),
      )).limit(1);
      if (!existing) throw new Error("DCGL idempotency constraint conflict without visible owner record.");
      const stored = mapRow(existing);
      if (!verifyDcglRunRecord(stored)) throw new DcglRunIntegrityError();
      if (stored.requestHash !== record.requestHash) throw new DcglRunConflictError();
      return { record: stored, idempotent: true };
    });
  },
  async listOwner(actorEmail, limit) {
    const rows = await db.select().from(regulatoryCalculationRunsTable)
      .where(eq(regulatoryCalculationRunsTable.actorEmail, actorEmail))
      .orderBy(desc(regulatoryCalculationRunsTable.createdAt))
      .limit(limit);
    return rows.map(mapRow);
  },
  async getOwner(actorEmail, runId) {
    const [row] = await db.select().from(regulatoryCalculationRunsTable).where(and(
      eq(regulatoryCalculationRunsTable.actorEmail, actorEmail),
      eq(regulatoryCalculationRunsTable.runId, runId),
    )).limit(1);
    return row ? mapRow(row) : null;
  },
};