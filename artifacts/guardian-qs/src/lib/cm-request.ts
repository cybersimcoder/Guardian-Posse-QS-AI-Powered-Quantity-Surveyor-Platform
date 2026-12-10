type Session = { identity: string; actor: string; epoch?: number };
type Dependencies = {
  session: () => Session | null;
  token: () => Promise<string | null>;
  storage: Storage;
  fetch: typeof fetch;
  crypto: Pick<Crypto, "randomUUID" | "subtle">;
};

const inFlight = new Set<string>();
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type CmRequestResult = {
  reconciled: boolean;
  cleanupWarning: boolean;
  attemptCaptureWarning: string | null;
};

/** A confirmed business commit must not hide a separate attempt-capture gap. */
export function cmSuccessNotification(result: CmRequestResult, title: string, reconciledTitle: string) {
  if (result.attemptCaptureWarning) return {
    title: "CM committed; attempt evidence needs review",
    description: result.attemptCaptureWarning + (result.cleanupWarning
      ? " Local operation-key cleanup also needs review." : ""),
  };
  return { title: result.cleanupWarning ? "CM committed; local key cleanup needs review"
    : result.reconciled ? reconciledTitle : title };
}

function attemptCaptureWarning(response: Response, value: Record<string, unknown>): string | null {
  const raw = value.cmAttemptCapture;
  const capture = raw && typeof raw === "object" && !Array.isArray(raw)
    ? raw as Record<string, unknown> : null;
  const attemptId = typeof capture?.attemptId === "string" && uuid.test(capture.attemptId)
    && response.headers.get("X-CM-Attempt-Id") === capture.attemptId ? capture.attemptId : null;
  if (attemptId && capture?.status === "recorded" && response.headers.get("X-CM-Attempt-Capture") === "recorded"
    && Number.isSafeInteger(capture.receiptId) && Number(capture.receiptId) > 0
    && response.headers.get("X-CM-Attempt-Receipt-Id") === String(capture.receiptId)) return null;
  return "The business outcome is confirmed, but its attempt-evidence acknowledgement is missing, inconsistent or unconfirmed."
    + (attemptId ? ` Review CM attempt ${attemptId}.` : "")
    + " Do not repeat the business action to repair logging; review retained records separately.";
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map(k => `${JSON.stringify(k)}:${canonical(record[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export async function sendCmRequest(
  url: string, init: { method: "POST" | "DELETE"; body?: string }, deps: Dependencies,
): Promise<CmRequestResult> {
  const session = deps.session();
  if (!session) throw new Error("CM requires a verified, ready account session. Nothing sent.");
  if (!deps.crypto?.subtle || typeof deps.crypto.randomUUID !== "function")
    throw new Error("CM operation keys require a browser secure context with Web Crypto. Nothing sent.");
  const sameSession = () => {
    const current = deps.session();
    if (!current || current.identity !== session.identity || current.actor !== session.actor || current.epoch !== session.epoch)
      throw new Error("CM account/session changed. Any dispatched outcome is unconfirmed; its key is retained.");
  };
  const digest = async (value: string) => Array.from(new Uint8Array(
    await deps.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
  )).map(b => b.toString(16).padStart(2, "0")).join("");
  const slot = `gp.cm.operation.v1:${await digest(JSON.stringify([session.identity, url, init.method]))}`;
  const input = await digest(canonical(init.body === undefined ? null : JSON.parse(init.body)));
  const actor = await digest(session.actor);
  sameSession();
  if (inFlight.has(slot)) throw new Error("This CM operation is already in flight. Nothing else sent.");
  inFlight.add(slot);
  try {
    const token = await deps.token();
    sameSession();
    if (!token) throw new Error("CM account token unavailable. Nothing sent.");
    let operation: { id: string; input: string; actor: string };
    let fresh = false;
    try {
      const saved = deps.storage.getItem(slot);
      fresh = saved === null;
      operation = saved === null ? { id: deps.crypto.randomUUID(), input, actor } : JSON.parse(saved);
      if (!uuid.test(operation.id) || !/^[0-9a-f]{64}$/.test(operation.input) || operation.actor !== actor)
        throw new Error("invalid operation record");
      if (operation.input !== input)
        throw new Error("changed-input");
      const record = JSON.stringify(operation);
      deps.storage.setItem(slot, record);
      if (deps.storage.getItem(slot) !== record) throw new Error("operation readback failed");
    } catch (error) {
      if (error instanceof Error && error.message === "changed-input")
        throw new Error("An earlier CM operation has an unconfirmed outcome. Restore its unchanged inputs to reconcile; no new operation was sent.");
      throw new Error("CM operation key storage is unavailable or invalid. Nothing sent; do not clear retained evidence to bypass this guard.");
    }
    let response: Response;
    let value: Record<string, unknown>;
    try {
      response = await deps.fetch(url, {
        // Protected same-origin gateways need their routing cookie; API authority still requires the verified bearer.
        ...init, credentials: "same-origin",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, "Idempotency-Key": operation.id },
      });
      value = await response.json();
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid acknowledgement");
    } catch {
      throw new Error(`CM outcome unconfirmed. Operation ${operation.id} is retained; submit the same unchanged request to reconcile. No automatic retry.`);
    }
    sameSession();
    // Only a first-attempt rejection can retire the key. A rejection during
    // reconciliation cannot disprove an earlier commit with a lost response.
    if (fresh && [400, 401, 403, 404, 422].includes(response.status) && typeof value.error === "string") {
      let cleanupFailed = false;
      try {
        deps.storage.removeItem(slot);
        cleanupFailed = deps.storage.getItem(slot) !== null;
      } catch { cleanupFailed = true; }
      throw new Error(`CM request rejected (HTTP ${response.status}). ${cleanupFailed
        ? "Local key cleanup failed; review retained evidence before another operation."
        : "Check inputs and current authority before submitting again."}`);
    }
    const committed = response.status === 409 && value.error === "cm_operation_already_committed"
      && value.operationId === operation.id && Number.isSafeInteger(value.receiptId) && Number(value.receiptId) > 0;
    if (response.headers.get("X-CM-Operation-Id") !== operation.id || (!response.ok && !committed))
      throw new Error(`CM outcome requires review (HTTP ${response.status}). Operation ${operation.id} remains retained; no new operation key or automatic retry.`);
    let cleanupWarning = false;
    try {
      deps.storage.removeItem(slot);
      if (deps.storage.getItem(slot) !== null) throw new Error("operation removal failed");
    } catch {
      cleanupWarning = true;
    }
    return { reconciled: committed, cleanupWarning, attemptCaptureWarning: attemptCaptureWarning(response, value) };
  } finally {
    inFlight.delete(slot);
  }
}
