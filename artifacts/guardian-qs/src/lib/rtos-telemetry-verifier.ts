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
    // An absolute URL avoids Vite's dynamic-import ?import rewrite. This is a
    // public, dependency-free download, not a module in Vite's source graph.
    const url = new URL(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/rtos-telemetry-verifier.mjs`, window.location.origin).href;
    const module = await import(/* @vite-ignore */ url);
    return await module.verifyRtosRun(run) as RtosVerification;
  } catch (error) {
    return { ok: false, receipts: [], verifiedAt: new Date().toISOString(),
      error: error instanceof Error ? error.message : "RTOS verifier could not load; nothing was verified" };
  }
}
