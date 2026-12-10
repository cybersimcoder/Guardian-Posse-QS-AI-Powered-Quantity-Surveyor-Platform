// Hardened receipt-relay client.
//
// The edge demos (Verigate, LivePipeline) push every attestation receipt to the
// core's durable ledger (POST /verigate/receipts). The relay is best-effort and
// must NEVER block or break the demo — but a silently-dropped relay is invisible,
// so you cannot tell whether the ledger is actually receiving anything.
//
// This helper keeps the "never blocks" guarantee while adding production hygiene:
//   • a per-attempt timeout (AbortController) so a hung socket can't pile up,
//   • bounded retry with exponential backoff on transient failures (network
//     errors, timeouts, 5xx, 429),
//   • NO retry on 4xx other than 429 (a contract/validation error won't fix
//     itself by retrying — e.g. a stale receipt rejected by the freshness gate),
//   • a structured outcome the caller can surface in the UI.
import { API_BASE } from "./api";
import type { AttestationReceipt } from "@workspace/verigate-contract";

export type RelayOutcome = {
  ok: boolean;
  status: number | null;
  attempts: number;
  error?: string;
};

const TIMEOUT_MS = 4000;
const MAX_ATTEMPTS = 3;
const BASE_BACKOFF_MS = 250;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function relayReceipt(
  receipt: AttestationReceipt,
): Promise<RelayOutcome> {
  let lastError = "";
  let lastStatus: number | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(`${API_BASE}verigate/receipts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receipt }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      lastStatus = res.status;
      if (res.ok) return { ok: true, status: res.status, attempts: attempt };
      // 4xx (except 429) is a client/contract error — retrying is pointless.
      if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        return {
          ok: false,
          status: res.status,
          attempts: attempt,
          error: `HTTP ${res.status}`,
        };
      }
      lastError = `HTTP ${res.status}`; // 5xx / 429 → retry
    } catch (e) {
      clearTimeout(timer);
      lastError =
        (e as Error).name === "AbortError" ? "timeout" : (e as Error).message;
    }
    if (attempt < MAX_ATTEMPTS) {
      await sleep(BASE_BACKOFF_MS * 2 ** (attempt - 1));
    }
  }

  return {
    ok: false,
    status: lastStatus,
    attempts: MAX_ATTEMPTS,
    error: lastError || "relay failed",
  };
}
