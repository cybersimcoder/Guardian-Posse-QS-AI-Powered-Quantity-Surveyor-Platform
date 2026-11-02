/**
 * Explicit isolated peer composition, never mounted on the normal app router.
 * Imports start no listener, database, worker or background task.
 */
import http from "node:http";
import type { AddressInfo } from "node:net";
import { parseStrictJson } from "./localAcceptanceRequest.js";
import { PEER_PATHS } from "./verigateNucleusTransport.js";

type Handler = (value: unknown) => Promise<unknown>;
export function nucleusPeerHandler(role: "authority" | "receiver", handlers: {
  authority?: Handler; accept?: Handler; readback?: Handler;
}): http.RequestListener {
  if ((role === "authority" && (!handlers.authority || handlers.accept || handlers.readback)) ||
      (role === "receiver" && (!handlers.accept || !handlers.readback || handlers.authority)))
    throw Error("exact_peer_role_required");
  return async (req, res) => {
    res.setHeader("cache-control", "no-store");
    res.setHeader("content-type", "application/json");
    res.setHeader("x-content-type-options", "nosniff");
    const reject = (status: number, error: string) => {
      res.statusCode = status; res.end(JSON.stringify({ error, productionReady: false }));
    };
    // These machine-only peers never accept browser sessions/cookies or ambient authority.
    if (req.headers.origin || req.headers.cookie || req.headers.authorization ||
        req.method !== "POST" || req.headers["content-type"] !== "application/json")
      return reject(403, "peer_request_denied");
    const route = req.url === PEER_PATHS.authority ? handlers.authority
      : req.url === PEER_PATHS.accept ? handlers.accept
      : req.url === PEER_PATHS.readback ? handlers.readback : undefined;
    if (!route) return reject(404, "peer_route_unavailable");
    const length = req.headers["content-length"];
    if (length && (!/^\d+$/.test(length) || Number(length) > 32_768))
      return reject(413, "peer_request_too_large");
    try {
      const chunks: Buffer[] = []; let bytes = 0;
      for await (const chunk of req) {
        bytes += Buffer.byteLength(chunk);
        if (bytes > 32_768) return reject(413, "peer_request_too_large");
        chunks.push(Buffer.from(chunk));
      }
      const value = parseStrictJson(Buffer.concat(chunks).toString("utf8"), 32_768);
      const result = await route(value), body = JSON.stringify(result);
      if (!body || Buffer.byteLength(body) > 32_768) return reject(503, "peer_reply_unavailable");
      res.statusCode = 200; res.end(body);
    } catch { reject(409, "peer_evidence_not_accepted"); }
  };
}
/** Caller must explicitly authorize the local listener; remote serving/TLS is not configured here. */
export async function startLocalNucleusPeer(
  handler: http.RequestListener, options: { allowLocalListener: boolean; port?: number },
) {
  if (!options.allowLocalListener || process.env.NODE_ENV === "production" || process.env.REPLIT_DEPLOYMENT)
    throw Error("local_acceptance_listener_not_authorized");
  const port = options.port ?? 0;
  if (!Number.isInteger(port) || (port !== 0 && (port < 1024 || port > 65535)))
    throw Error("unprivileged_peer_port_required");
  const server = http.createServer(handler);
  server.requestTimeout = 5_000; server.headersTimeout = 5_000;
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject); server.listen(port, "127.0.0.1", resolve);
  });
  const address = server.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${address.port}`, pid: process.pid,
    close: () => new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
      server.closeAllConnections();
    }),
  };
}
