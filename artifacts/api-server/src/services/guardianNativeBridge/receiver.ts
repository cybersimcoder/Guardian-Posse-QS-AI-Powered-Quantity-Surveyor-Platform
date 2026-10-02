import http from "node:http";
import { NativeBridgeDenied } from "./protocol.js";
import { NativeDocumentBridge } from "./bridge.js";
import { ZodError } from "zod";

/** Loopback-only qualification receiver; no CORS, unsigned dispatch or live mode. */
export function createNativeQualificationReceiver(bridge: NativeDocumentBridge) {
  return http.createServer(async (request, response) => {
    const send = (status: number, body: unknown) => {
      if (response.destroyed) return;
      response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
      response.end(JSON.stringify(body));
    };
    try {
      if (request.method === "GET" && request.url === "/health") {
        return send(200, { schema: "gp.native.receiver-health.v1", mode: "qualification",
          liveAdmission: false, defenseVerdict: "NOT_RUN",
          operation: "hub.document.inspect", independentObserver: "NOT_QUALIFIED",
          governorIntegration: "NOT_CONNECTED", physicalInstallation: "NOT_VERIFIED" });
      }
      if (request.method !== "POST" || !["/requests", "/controls"].includes(request.url ?? "")) {
        return send(404, { error: "route_unavailable" });
      }
      if ((request.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase() !== "application/json") {
        return send(415, { error: "json_required" });
      }
      let size = 0;
      const chunks: Buffer[] = [];
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 32768) return send(413, { error: "request_too_large" });
        chunks.push(chunk);
      }
      const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (request.url === "/requests") {
        return send(202, { accepted: true, liveAdmission: false, receipt: await bridge.submit(data) });
      }
      return send(200, { liveAdmission: false, ...await bridge.control(data) });
    } catch (error) {
      if (error instanceof NativeBridgeDenied) return send(403, { error: error.reason, liveAdmission: false });
      if (error instanceof ZodError || error instanceof SyntaxError || error instanceof TypeError) {
        return send(400, { error: "invalid_native_request", liveAdmission: false });
      }
      return send(503, { error: "native_receiver_unavailable", liveAdmission: false });
    }
  });
}