import type { makeSiemEvent } from "./siemEvent.js";

export class SiemDeliveryError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

export function prepareSiemDelivery(
  endpoint: string, authHeader?: string, env: NodeJS.ProcessEnv = process.env,
) {
  let url: URL;
  try { url = new URL(endpoint); }
  catch { throw new SiemDeliveryError(400, "invalid_siem_endpoint"); }
  if (url.protocol !== "https:" || url.username || url.password || url.hash) {
    throw new SiemDeliveryError(400, "siem_https_without_userinfo_required");
  }
  const entries = (env.GP_SIEM_ALLOWED_ORIGINS ?? "").split(",").map(x => x.trim()).filter(Boolean);
  if (!entries.length) throw new SiemDeliveryError(503, "siem_receiver_approval_required");
  const origins = entries.map(entry => {
    try {
      const approved = new URL(entry);
      if (approved.protocol !== "https:" || approved.username || approved.password
        || approved.pathname !== "/" || approved.search || approved.hash) throw Error();
      return approved.origin;
    } catch { throw new SiemDeliveryError(503, "siem_receiver_policy_invalid"); }
  });
  if (!origins.includes(url.origin)) throw new SiemDeliveryError(403, "siem_receiver_not_approved");
  const headers = new Headers({ "Content-Type": "application/json" });
  if (authHeader) {
    const separator = authHeader.indexOf(":");
    const name = authHeader.slice(0, separator).trim();
    const value = authHeader.slice(separator + 1).trim();
    if (separator <= 0 || !/^[A-Za-z0-9-]+$/.test(name) || !value || /[\r\n]/.test(value)
      || /^(host|content-length|content-type|connection|transfer-encoding|cookie|proxy-.*|forwarded|x-forwarded-.*)$/i.test(name)) {
      throw new SiemDeliveryError(400, "invalid_siem_auth_header");
    }
    try { headers.set(name, value); }
    catch { throw new SiemDeliveryError(400, "invalid_siem_auth_header"); }
  }
  return { url, headers };
}

export async function sendSiemEvents(
  prepared: ReturnType<typeof prepareSiemDelivery>,
  events: ReturnType<typeof makeSiemEvent>[],
  format: "json_single" | "json_array" | "cef_syslog",
  fetcher: typeof fetch = fetch,
  timeoutMs = 5_000,
) {
  const selected = format === "json_single" ? events.slice(0, 1) : events;
  if (!selected.length) return {
    success: false, status: null, events_sent: 0, events_attempted: 0,
    endpoint: prepared.url.origin, format, delivery_state: "NOT_ATTEMPTED",
    note: "No audit events available; no request sent.",
  };
  const headers = new Headers(prepared.headers);
  if (format === "cef_syslog") headers.set("Content-Type", "text/plain");
  const body = format === "json_array" ? JSON.stringify(selected)
    : format === "json_single" ? JSON.stringify(selected[0])
    : selected.map(event => event.cef_string).join("\n");
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new SiemDeliveryError(504, "siem_delivery_timeout_outcome_unknown"));
      }, timeoutMs);
    });
    const response = await Promise.race([
      fetcher(prepared.url.toString(), {
        method: "POST", headers, body, redirect: "error", signal: controller.signal,
      }), deadline,
    ]);
    // Never read or echo receiver bodies, which may contain intake tokens or private data.
    void response.body?.cancel().catch(() => undefined);
    const accepted = response.ok && response.status !== 207;
    return {
      success: accepted, status: response.status,
      events_sent: accepted ? selected.length : 0, events_attempted: selected.length,
      endpoint: prepared.url.origin, format,
      delivery_state: response.status === 207 ? "PARTIAL_OR_UNKNOWN"
        : accepted ? "HTTP_ACCEPTED_UNVERIFIED" : "REJECTED",
      note: accepted
        ? `${selected.length} event(s) in an HTTP-accepted request. Storage, individual acceptance and signature verification are not confirmed.`
        : "Receiver did not confirm whole-request acceptance. No automatic retry.",
    };
  } catch (error) {
    if (error instanceof SiemDeliveryError) throw error;
    throw new SiemDeliveryError(502, "siem_delivery_failed_outcome_unknown");
  } finally {
    if (timer) clearTimeout(timer);
  }
}
