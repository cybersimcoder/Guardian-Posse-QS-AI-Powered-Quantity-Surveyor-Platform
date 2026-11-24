#!/usr/bin/env node
// Deliberately bounded qualification helper, not a general MCP server.
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

export const TEST_TOOL = {
  name: "read_test_status",
  description: "Return fixed synthetic data to test Jacob's read-only MCP connector.",
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  inputSchema: {
    type: "object", properties: { label: { type: "string", enum: ["jacob-test"] } },
    required: ["label"], additionalProperties: false,
  },
};
export const TEST_STATUS = "SYNTHETIC TEST ONLY: Jacob MCP read succeeded.";

export function createTestServer(report = () => {}) {
  const server = createServer({ requestTimeout: 5000, headersTimeout: 5000, maxHeaderSize: 4096 }, async (req, res) => {
    const json = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body));
    };
    // Browser origins and non-loopback host headers are never admitted.
    // Other processes in the same OS account can call this credentialless test helper.
    if (req.headers.origin !== undefined || req.headers.host !== `127.0.0.1:${server.address().port}`) {
      req.resume(); json(403, { error: "Only direct numeric-loopback clients are allowed." }); return;
    }
    if (req.url !== "/mcp" || req.method !== "POST" || req.headers.authorization ||
      !(req.headers["content-type"] ?? "").startsWith("application/json")) {
      req.resume(); json(400, { error: "Use POST /mcp with JSON and no credentials." }); return;
    }
    let size = 0;
    const chunks = [];
    try {
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 4096) { json(413, { error: "Request exceeds 4 KiB." }); return; }
        chunks.push(chunk);
      }
      const request = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!request || Array.isArray(request) || request.jsonrpc !== "2.0" ||
        typeof request.method !== "string") throw new Error("Invalid envelope");
      const hasId = typeof request.id === "string" || Number.isSafeInteger(request.id);
      const reply = result => json(200, { jsonrpc: "2.0", id: request.id, result });
      const reject = (code, message) => json(400, { jsonrpc: "2.0", id: hasId ? request.id : null, error: { code, message } });
      if (request.method === "notifications/initialized" && request.id === undefined) {
        res.writeHead(202).end(); report("INITIALIZED (no tool executed)"); return;
      }
      if (!hasId) { reject(-32600, "A request ID is required."); return; }
      switch (request.method) {
        case "initialize":
          if (request.params?.protocolVersion !== "2025-03-26") {
            reject(-32602, "Only protocol 2025-03-26 is supported."); return;
          }
          reply({ protocolVersion: "2025-03-26", serverInfo: { name: "jacob-local-test-only", version: "1.0.0" }, capabilities: { tools: {} } });
          report("INITIALIZE (no tool executed)"); return;
        case "ping": reply({}); return;
        case "tools/list":
          reply({ tools: [TEST_TOOL] }); report("CATALOG LISTED (no tool executed)"); return;
        case "tools/call": {
          const args = request.params?.arguments;
          if (request.params?.name !== TEST_TOOL.name || !args || Array.isArray(args) ||
            Object.keys(args).length !== 1 || args.label !== "jacob-test") {
            reject(-32602, "Only read_test_status with exactly {\"label\":\"jacob-test\"} is allowed."); return;
          }
          reply({ isError: false, content: [{ type: "text", text: TEST_STATUS }] });
          report("READ EXECUTED: read_test_status (synthetic data only)"); return;
        }
        default: reject(-32601, "Method not supported by this test helper.");
      }
    } catch {
      if (!res.headersSent) json(400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Invalid bounded JSON request." } });
    }
  });
  server.maxConnections = 8;
  server.keepAliveTimeout = 1000;
  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const server = createTestServer(message => console.log(message));
  server.on("error", error => {
    console.error(error.code === "EADDRINUSE"
      ? "STOP: port 18765 is occupied. No existing process was stopped."
      : "STOP: the local MCP test helper could not start.");
    process.exitCode = 1;
  });
  server.listen(18765, "127.0.0.1", () => {
    console.log("TEST ONLY: http://127.0.0.1:18765/mcp");
    console.log('Tool: read_test_status | Exact arguments: {"label":"jacob-test"}');
    console.log("No files, credentials, subprocesses or outbound calls. Press Control-C to stop.");
  });
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => {
    server.close();
    server.closeAllConnections();
  });
}
