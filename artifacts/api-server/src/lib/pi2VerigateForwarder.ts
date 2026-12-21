export interface Pi2EnvelopeForwardInput {
  nodeId: string;
  profile: string;
  originalSha256: string;
  restoredSha256: string;
  originalLength: number;
  restoredLength: number;
}

export interface Pi2EnvelopeForwardResult {
  forwarded: boolean;
  verdict?: string;
  receiptId?: string;
  error?: string;
}

function normalizePi2BaseUrl(raw: string | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/**
 * Best-effort, fail-isolated forwarder from the Mac Hub NC2 decoder to the
 * independent Pi 2 VeriGate Verifier (`POST /api/verify/envelope`).
 *
 * Opt-in via `VERIGATE_PI2_URL` (e.g. `http://192.168.1.50:7440`).
 * Never throws and never blocks Pi 1 -> Hub ingest when Pi 2 is offline or unset.
 */
export async function forwardNucleusEnvelopeToPi2Verigate(
  input: Pi2EnvelopeForwardInput,
  options?: { baseUrl?: string; timeoutMs?: number },
): Promise<Pi2EnvelopeForwardResult> {
  const baseUrl = normalizePi2BaseUrl(options?.baseUrl ?? process.env.VERIGATE_PI2_URL);
  if (!baseUrl) {
    return { forwarded: false };
  }

  const timeoutMs = options?.timeoutMs ?? 3000;
  try {
    const res = await fetch(`${baseUrl}/api/verify/envelope`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = (await res.json().catch(() => null)) as {
      receipt?: { verdict?: string; receiptId?: string };
      error?: string;
    } | null;

    if (!res.ok) {
      return {
        forwarded: false,
        verdict: body?.receipt?.verdict,
        receiptId: body?.receipt?.receiptId,
        error: body?.error ?? `HTTP_${res.status}`,
      };
    }

    return {
      forwarded: true,
      verdict: body?.receipt?.verdict,
      receiptId: body?.receipt?.receiptId,
    };
  } catch (err) {
    return {
      forwarded: false,
      error: err instanceof Error ? err.message : "FORWARD_FAILED",
    };
  }
}
