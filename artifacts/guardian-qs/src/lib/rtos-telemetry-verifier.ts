export interface RtosVerification {
  ok: boolean;
  error?: string;
  verifiedAt: string;
  keyFingerprint?: string;
  trust?: string;
  receipts: { ok: boolean; payload: Record<string, unknown> }[];
}

/** Load the same dependency-free verifier that is available for offline download. */
export async function verifyRtosTelemetry(run: unknown): Promise<RtosVerification> {
  try {
    const url = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/rtos-telemetry-verifier.mjs`;
    const module = await import(/* @vite-ignore */ url);
    return await module.verifyRtosRun(run) as RtosVerification;
  } catch (error) {
    return { ok: false, receipts: [], verifiedAt: new Date().toISOString(),
      error: error instanceof Error ? error.message : "RTOS verifier could not load; nothing was verified" };
  }
}
