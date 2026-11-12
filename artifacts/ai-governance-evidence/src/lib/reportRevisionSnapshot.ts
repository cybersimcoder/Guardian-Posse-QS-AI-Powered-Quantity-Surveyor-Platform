import { buildPrintableComplianceReport, ReportValidationError, type PrintableReportInput } from '@/lib/printableComplianceReport';

export const GOVERNANCE_DOCUMENT_LAYOUT = 'governance-printable-v1' as const;
/** Existing Guardian Posse formats; not externally production-qualified. */
export const TEMPLATE_SET_NOTE = 'Existing Guardian Posse professional formats (not externally production-qualified or certified).';

interface Options {
  project: { id: number; name: string } | null;
  templateSet: string;
  approverEmail: string;
  capturedAt: string;
}

/**
 * Builds a consistent DRAFT revision snapshot and prevalidates it with the same
 * shared builder the server uses. Approval is never carried by the client snapshot.
 */
export function buildRevisionSnapshot(form: Record<string, unknown>, opts: Options):
  { ok: true; snapshot: Record<string, unknown> } | { ok: false; error: string } {
  // Document content validated by the shared builder; revision metadata is added alongside.
  const documentInput: Record<string, unknown> = {
    ...form,
    approvalState: 'DRAFT',
    explicitHumanAttestation: false,
    generatedAt: opts.capturedAt,
  };
  const snapshot: Record<string, unknown> = {
    ...documentInput,
    documentLayout: GOVERNANCE_DOCUMENT_LAYOUT,
    templateSet: opts.templateSet,
    // Server requires approvalName to equal the approver's normalized email for later APPROVED review.
    ...(opts.approverEmail ? { approverEmail: opts.approverEmail, approvalName: opts.approverEmail.trim().toLowerCase() } : {}),
    ...(opts.project ? { projectId: opts.project.id, projectName: opts.project.name } : {}),
  };
  const missing = ['organization', 'system', 'boundary', 'owner', 'preparer', 'classification', 'reportingPeriod']
    .filter(k => !String(documentInput[k] ?? '').trim());
  if (missing.length) return { ok: false, error: `Cannot freeze revision. Required fields missing: ${missing.join(', ')}.` };
  try {
    buildPrintableComplianceReport(documentInput as unknown as PrintableReportInput);
  } catch (e) {
    return { ok: false, error: e instanceof ReportValidationError ? `Cannot freeze revision: ${e.message}` : `Cannot freeze revision: the document could not be rendered with the current fields (${e instanceof Error ? e.message : 'unknown error'}).` };
  }
  return { ok: true, snapshot };
}

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();

/** APPROVED review prerequisite: latest saved revision is new-layout and names the signed-in actor's email. */
export function savedApproverMatches(latest: { inputSnapshot?: unknown } | null | undefined, actorEmail: string | undefined): boolean {
  if (!latest || !actorEmail) return false;
  const snap = (latest.inputSnapshot ?? {}) as Record<string, unknown>;
  return snap.documentLayout === GOVERNANCE_DOCUMENT_LAYOUT && norm(snap.approvalName) === norm(actorEmail) && norm(snap.approvalName) !== '';
}
