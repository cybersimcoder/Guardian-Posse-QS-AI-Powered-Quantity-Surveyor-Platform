/** Optional listener adapter; never mounted on the public application router.
 * The operator owns TLS termination in this process. Forwarded headers grant nothing.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { TLSSocket } from "node:tls";
import { encodeWire, readWire } from "./verigateNucleusWire.js";

export function nucleusHttpsHandler(endpoint: string, rpc: (value: unknown) => Promise<unknown>) {
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.search || url.hash || url.username || url.password)
    throw Error("exact_https_endpoint_required");
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (!(req.socket as TLSSocket).encrypted || req.method !== "POST" ||
        req.url !== url.pathname || req.headers["content-type"] !== "application/json") {
      res.writeHead(403); res.end('{"error":"exchange_not_authorized"}'); return;
    }
    req.setTimeout(5000, () => req.destroy());
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        (async () => rpc(await readWire(req)))(),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(Error("exchange_deadline")), 5000);
        }),
      ]);
      res.writeHead(200); res.end(encodeWire(result));
    } catch {
      // No private input, credential diagnostics or raw exception leaves this boundary.
      if (!res.headersSent) res.writeHead(403);
      res.end('{"error":"exchange_not_authorized"}');
    } finally { if (timer) clearTimeout(timer); }
  };
}
