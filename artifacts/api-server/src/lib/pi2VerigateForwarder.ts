export interface Pi2EnvelopeForwardInput {
  nodeId: string;
  profile: string;
  originalSha256: string;
  restoredSha256: string;
  originalLength: number;
  restoredLength: number;
  signedPayload?: string;
  signatureBase64?: string;
}

export interface Pi2EnvelopeForwardResult {
  forwarded: boolean;
  verdict?: string;
  receiptId?: string;
  ed25519Verified?: boolean | null;
  error?: string;
}

export interface Pi2PostureResponse {
  configured: boolean;
  reachable: boolean;
  pi2Url: string | null;
  posture: Record<string, unknown> | null;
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
 * Opt-in via `VERIGATE_PI2_URL` (e.g. `http://100.118.119.65:7440`).
 * Passes Pi 1's original canonical `signedPayload` + `signatureBase64` when
 * present so Pi 2 can independently verify Pi 1's Ed25519 signature against
 * its own pinned public key. Never throws and never blocks Pi 1 -> Hub ingest.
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
      receipt?: { verdict?: string; receiptId?: string; ed25519Verified?: boolean | null };
      error?: string;
    } | null;

    if (!res.ok) {
      return {
        forwarded: false,
        verdict: body?.receipt?.verdict,
        receiptId: body?.receipt?.receiptId,
        ed25519Verified: body?.receipt?.ed25519Verified ?? null,
        error: body?.error ?? `HTTP_${res.status}`,
      };
    }

    return {
      forwarded: true,
      verdict: body?.receipt?.verdict,
      receiptId: body?.receipt?.receiptId,
      ed25519Verified: body?.receipt?.ed25519Verified ?? null,
    };
  } catch (err) {
    return {
      forwarded: false,
      error: err instanceof Error ? err.message : "FORWARD_FAILED",
    };
  }
}

/** Read-only posture probe from the Mac Hub to Pi 2 (`GET /api/posture`). */
export async function fetchPi2VerigatePosture(options?: {
  baseUrl?: string;
  timeoutMs?: number;
}): Promise<Pi2PostureResponse> {
  const baseUrl = normalizePi2BaseUrl(options?.baseUrl ?? process.env.VERIGATE_PI2_URL);
  if (!baseUrl) {
    return { configured: false, reachable: false, pi2Url: null, posture: null };
  }

  const timeoutMs = options?.timeoutMs ?? 3000;
  try {
    const res = await fetch(`${baseUrl}/api/posture`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      return {
        configured: true,
        reachable: false,
        pi2Url: baseUrl,
        posture: null,
        error: `HTTP_${res.status}`,
      };
    }
    const posture = (await res.json()) as Record<string, unknown>;
    return { configured: true, reachable: true, pi2Url: baseUrl, posture };
  } catch (err) {
    return {
      configured: true,
      reachable: false,
      pi2Url: baseUrl,
      posture: null,
      error: err instanceof Error ? err.message : "UNREACHABLE",
    };
  }
}
