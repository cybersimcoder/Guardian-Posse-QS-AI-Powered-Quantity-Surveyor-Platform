// Disposable local browser acceptance server. No production entry imports this.
import express from "express";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { createDocumentApp } from "./http.js";
import { fixture, owner, reader, contributor, outsider } from "./fixtures.test-support.js";
const f = fixture(undefined, { send: async () => ({ id: "synthetic-mail-provider" }) }), publicDir = process.argv[2];
if (!publicDir || !path.isAbsolute(publicDir) || !publicDir.includes("generated-artifacts"))
  throw new Error("Explicit generated fixture asset directory required");
let origin = "";
const tickets = new Map<string, { key: string; size: number; expires: number }>();
f.objects.upload = async (key, size) => {
  const ticket = randomUUID();
  tickets.set(ticket, { key, size, expires: Date.now() + 300000 });
  return { uploadUrl: `${origin}/test-upload/${ticket}`, headers: { "Content-Type": "application/octet-stream",
    "x-goog-if-generation-match": "0" }, expiresAt: new Date(Date.now() + 300000).toISOString() };
};
const frontend = express.Router();
frontend.put("/test-upload/:ticket", express.raw({ type: "*/*", limit: "10mb" }), (req, res) => {
  const t = tickets.get(req.params.ticket);
  if (!t || t.expires < Date.now() || f.data.has(t.key) || req.body.length !== t.size) { res.sendStatus(409); return; }
  f.data.set(t.key, { bytes: Buffer.from(req.body), generation: randomUUID() }); res.sendStatus(200);
});
frontend.post("/test-expire-reservations", async (_req, res) => {
  await f.store.transaction(s => { for (const d of s.documents) d.createdAt = new Date(Date.now() - 7 * 60000).toISOString(); });
  res.sendStatus(200);
});
frontend.get("/documents.html", (_req, res) => {
  res.type("html").send('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="gp-documents-clerk-publishable-key" content="pk_test_fixtureonly"><title>Disposable document acceptance fixture</title><link rel="stylesheet" href="/fixture.css"><body><div id="root"></div><script type="module" src="/fixture.js"></script></body></html>');
});
frontend.use(express.static(publicDir));
const deps = { host: "", service: f.service, frontend,
  authenticate: (_req: express.Request, _res: express.Response, next: express.NextFunction) => next(),
  resolveIdentity: async (req: express.Request) => {
    const cookie = req.get("cookie") ?? "";
    return cookie.includes("fixtureIdentity=owner") ? owner : cookie.includes("fixtureIdentity=reader") ? reader :
      cookie.includes("fixtureIdentity=contributor") ? contributor : cookie.includes("fixtureIdentity=outsider") ? outsider : null;
  } };
const app = createDocumentApp(deps);
// Simulates only the trusted TLS ingress for this loopback test. This rewrite
// never exists in the shipping app, which requires the actual HTTPS origin.
const server = createServer((req, res) => {
  if (req.headers.origin === origin) req.headers.origin = origin.replace("http:", "https:");
  app(req, res);
});
server.listen(0, "127.0.0.1", () => {
  const address = server.address() as { port: number };
  origin = `http://127.0.0.1:${address.port}`; deps.host = `127.0.0.1:${address.port}`;
  process.stdout.write(JSON.stringify({ origin }) + "\n");
});
process.on("SIGTERM", () => server.close(() => process.exit(0)));
