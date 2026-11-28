import { it, expect } from "vitest";
import { once } from "node:events";
import { request as httpRequest } from "node:http";
import { createDocumentApp } from "./http.js";
import { fixture, owner } from "./fixtures.test-support.js";
import { sha256 } from "../authority.js";

it("requires trusted host, exact mutation origin and verified identity; serves only attachment bytes", async () => {
  const f = fixture();
  const app = createDocumentApp({ host: "documents.example.test", service: f.service,
    authenticate: (_req, _res, next) => next(),
    resolveIdentity: async req => req.get("x-test-identity") === "owner" ? owner : null,
    frontend: (req, res, next) => req.path === "/documents.html" ? res.type("html").send("Document sign-in") : next() });
  const server = app.listen(0, "127.0.0.1"); await once(server, "listening");
  const port = (server.address() as { port: number }).port;
  const request = (path: string, init: RequestInit = {}) => new Promise<Response>((resolve, reject) => {
    const r = httpRequest({ hostname: "127.0.0.1", port, path, method: init.method ?? "GET",
      headers: { host: "documents.example.test", origin: "https://documents.example.test",
        "x-test-identity": "owner", ...init.headers } }, res => {
      const chunks: Buffer[] = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("end", () => resolve(new Response(Buffer.concat(chunks), {
        status: res.statusCode, headers: res.headers as Record<string, string>,
      })));
    });
    r.on("error", reject); r.end(init.body);
  });
  try {
    expect((await request("/healthz", { headers: { host: "attacker.example.test" } })).status).toBe(421);
    expect((await request("/api/white-label-documents/state", { headers: { "x-test-identity": "" } })).status).toBe(401);
    expect((await request("/api/white-label-documents/command", { method: "POST", headers: { origin: "" } })).status).toBe(403);
    expect((await request("/api/white-label-documents/state", { headers: { "sec-fetch-site": "cross-site" } })).status).toBe(421);
    const navigation = { origin: "", "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
    expect((await request("/documents.html", { headers: navigation })).status).toBe(200);
    expect((await request("/api/white-label-documents/state", { headers: navigation })).status).toBe(421);
    expect((await request("/documents.html", { headers: { ...navigation, "sec-fetch-dest": "iframe" } })).status).toBe(421);
    expect((await request("/api/white-label-documents/state")).status).toBe(200);
    for (const path of ["/api/ai", "/api/storage/objects/x", "/api/white-label-pilot/evidence", "/api/projects"])
      expect((await request(path)).status).toBe(404);
    const content = Buffer.from("<script>alert('never executed')</script>\n");
    const ticket = await (await request("/api/white-label-documents/uploads", { method: "POST",
      headers: { "content-type": "application/json" }, body: JSON.stringify({
        name: "untrusted.txt", size: content.length, sha256: sha256(content), nonCuiAcknowledged: true,
      }) })).json();
    const row = f.read().documents[0];
    f.data.set(row.objectKey, { bytes: content, generation: "1" });
    expect((await request(`/api/white-label-documents/${ticket.id}/complete`, { method: "POST" })).status).toBe(200);
    const result = await request(`/api/white-label-documents/${ticket.id}/download`);
    expect(result.status).toBe(200);
    expect(result.headers.get("content-type")).toContain("application/octet-stream");
    expect(result.headers.get("content-disposition")).toContain("attachment;");
    expect(result.headers.get("content-security-policy")).toContain("sandbox");
    expect(result.headers.get("cache-control")).toContain("no-store");
    expect(Buffer.from(await result.arrayBuffer()).equals(content)).toBe(true);
    expect((await request("/api/white-label-documents/uploads", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ oversized: "x".repeat(5000) }) })).status).toBe(413);
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});
