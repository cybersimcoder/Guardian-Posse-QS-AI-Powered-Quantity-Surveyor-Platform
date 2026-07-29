/**
 * FAM-EVC Bridge Utility
 * EVBR-CR (GP-#1458) — Evidence Bridge Receipt
 * EVBS-CR (GP-#1459) — Bridge Status Receipt
 * EVBQ-CR (GP-#1460) — Bridge Queue Receipt (offline queue pattern)
 *
 * Fire-and-forget helper: captures evidence from SpiderClaw and pushes it to
 * the FAM-EVC Evidence Collector. Falls back to a localStorage queue when the
 * api-server is unreachable; the queue is flushed on the next successful call.
 */

const QUEUE_KEY = "evc-bridge-queue";
const MAX_QUEUE = 50;

export interface BridgePayload {
  controlId:    string;
  artifact:     string;
  artifactType?: string;
  author?:      string;
  note?:        string;
  source:       string;
  sourcePage:   string;
}

/** Resolve the bridge endpoint URL — mirrors guardian-qs getApiBase() logic. */
function bridgeUrl(): string {
  const base = (import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "")
    .replace("/guardian-qs", "/api-server");
  return `${base}/api/otcomply/intelligence/evidence/bridge`;
}

/** Lightweight online probe (EVBS-CR GP-#1459). */
export async function isBridgeOnline(): Promise<boolean> {
  try {
    const base = (import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "")
      .replace("/guardian-qs", "/api-server");
    const r = await fetch(`${base}/api/otcomply/intelligence/evidence/bridge/status`, {
      signal: AbortSignal.timeout(3000),
    });
    return r.ok;
  } catch {
    return false;
  }
}

/** Read the offline queue from localStorage. */
function readQueue(): BridgePayload[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]") as BridgePayload[];
  } catch {
    return [];
  }
}

/** Write the offline queue back to localStorage. */
function writeQueue(q: BridgePayload[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-MAX_QUEUE)));
  } catch { /* storage quota — silently ignore */ }
}

/** Add a payload to the offline queue (EVBQ-CR GP-#1460). */
function enqueue(payload: BridgePayload): void {
  const q = readQueue();
  q.push(payload);
  writeQueue(q);
}

/** How many items are waiting in the offline queue. */
export function getBridgeQueueCount(): number {
  return readQueue().length;
}

/**
 * Fire-and-forget bridge push (EVBR-CR GP-#1458).
 * On network failure: silently queues the payload for later retry.
 * Never throws — SpiderClaw evidence capture is unaffected either way.
 */
export async function bridgeEvidence(payload: BridgePayload): Promise<void> {
  try {
    const r = await fetch(bridgeUrl(), {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(payload),
      signal:  AbortSignal.timeout(5000),
    });
    if (r.ok) {
      // Successfully bridged — also flush any queued items
      void flushBridgeQueue();
      return;
    }
    // Non-2xx (e.g. invalid controlId) — don't queue, just drop
  } catch {
    // Network offline — queue for retry
    enqueue(payload);
  }
}

/**
 * Retry all queued bridge payloads (EVBQ-CR GP-#1460).
 * Call on page load or after a known-online event.
 * Removes successfully sent items; leaves failed ones in the queue.
 */
export async function flushBridgeQueue(): Promise<void> {
  const q = readQueue();
  if (!q.length) return;

  const remaining: BridgePayload[] = [];
  for (const item of q) {
    try {
      const r = await fetch(bridgeUrl(), {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify(item),
        signal:  AbortSignal.timeout(5000),
      });
      if (!r.ok) remaining.push(item);
    } catch {
      remaining.push(item);
      break; // still offline — stop trying
    }
  }
  writeQueue(remaining);
}
