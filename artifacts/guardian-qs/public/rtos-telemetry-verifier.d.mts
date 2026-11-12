export function canonicalRtos(value: unknown): string;
export function verifyRtosRun(run: unknown, expectedFingerprint?: string, subtle?: unknown): Promise<{
  ok: boolean; error?: string; receipts: { ok: boolean; payload: Record<string, unknown> }[];
  verifiedAt: string; keyFingerprint?: string; trust?: string;
}>;
