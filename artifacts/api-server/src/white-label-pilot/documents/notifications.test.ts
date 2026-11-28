import { afterEach, expect, it, vi } from "vitest";
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { documentNotifications } from "./notifications.js";
const dirs: string[] = [];
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true }); });
function binding() {
  const root = mkdtempSync(path.join(tmpdir(), "document-mail-test-")); dirs.push(root);
  const file = path.join(root, "binding.json"), deploymentId = randomUUID(), host = "documents.example.test";
  const data = { deploymentId, host, approved: true, from: "notices@example.test",
    recipients: ["recipient@example.test"], egressOrigin: "https://api.resend.com" };
  writeFileSync(file, JSON.stringify(data), { mode: 0o600 });
  vi.stubEnv("WL_DOCUMENTS_NOTIFICATION_BINDING_FILE", file);
  vi.stubEnv("WL_DOCUMENTS_RESEND_API_KEY", "synthetic-dedicated-test-key");
  return { file, data, deploymentId, host };
}
it("stays disabled without its own binding, even if shared mail exists", () => {
  vi.stubEnv("WL_DOCUMENTS_NOTIFICATION_BINDING_FILE", "");
  vi.stubEnv("RESEND_API_KEY", "synthetic-shared-key");
  expect(documentNotifications(randomUUID(), "documents.example.test")).toBeUndefined();
});
it("sends only a minimal protected address using a dedicated credential and stable key", async () => {
  const b = binding(), fetch = vi.fn(async () => new Response(JSON.stringify({ id: "provider-test-id" })));
  vi.stubGlobal("fetch", fetch);
  const transport = documentNotifications(b.deploymentId, b.host)!;
  expect(await transport.send({ to: b.data.recipients[0], idempotencyKey: "stable-test-id" })).toEqual({ id: "provider-test-id" });
  const [url, request] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("https://api.resend.com/emails");
  expect(request.redirect).toBe("error");
  expect(request.signal).toBeInstanceOf(AbortSignal);
  expect(request.headers).toMatchObject({ "Idempotency-Key": "stable-test-id", Authorization: "Bearer synthetic-dedicated-test-key" });
  const body = JSON.parse(String(request.body));
  expect(Object.keys(body).sort()).toEqual(["from", "subject", "text", "to"]);
  expect(body.text.match(/https:\/\/\S+/g)).toEqual(["https://documents.example.test/documents.html"]);
  expect(body.text).not.toMatch(/token|secret|sha256|filename|storage|download/i);
});
it("fails closed on binding drift, non-approved recipients, mismatched deployment and unsafe custody", async () => {
  const b = binding(), fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
  const transport = documentNotifications(b.deploymentId, b.host)!;
  await expect(transport.send({ to: "other@example.test", idempotencyKey: "x" })).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
  writeFileSync(b.file, JSON.stringify({ ...b.data, approved: false }));
  await expect(transport.send({ to: b.data.recipients[0], idempotencyKey: "x" })).rejects.toThrow();
  writeFileSync(b.file, JSON.stringify(b.data));
  expect(() => documentNotifications(randomUUID(), b.host)).toThrow("binding mismatch");
  chmodSync(b.file, 0o666);
  expect(() => documentNotifications(b.deploymentId, b.host)).toThrow("binding unavailable");
});
it("does not label provider errors or malformed acceptance as sent", async () => {
  const b = binding();
  for (const response of [new Response("private provider error", { status: 503 }), new Response("{}")]) {
    vi.stubGlobal("fetch", vi.fn(async () => response));
    await expect(documentNotifications(b.deploymentId, b.host)!.send({ to: b.data.recipients[0], idempotencyKey: "x" }))
      .rejects.toThrow();
  }
});
