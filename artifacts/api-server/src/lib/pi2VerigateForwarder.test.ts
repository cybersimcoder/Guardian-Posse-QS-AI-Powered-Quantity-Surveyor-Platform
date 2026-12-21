import http from "node:http";
import { describe, it, expect, afterEach } from "vitest";
import { forwardNucleusEnvelopeToPi2Verigate } from "./pi2VerigateForwarder.js";

const SAMPLE_ENVELOPE = {
  nodeId: "sovereign-pi-1",
  profile: "nc2-lz77-v2-binary",
  originalSha256: "a".repeat(64),
  restoredSha256: "a".repeat(64),
  originalLength: 128,
  restoredLength: 128,
};

describe("forwardNucleusEnvelopeToPi2Verigate", () => {
  const servers: http.Server[] = [];

  afterEach(async () => {
    delete process.env.VERIGATE_PI2_URL;
    while (servers.length > 0) {
      const srv = servers.pop()!;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it("no-ops cleanly when VERIGATE_PI2_URL is unset", async () => {
    const res = await forwardNucleusEnvelopeToPi2Verigate(SAMPLE_ENVELOPE);
    expect(res).toEqual({ forwarded: false });
  });

  it("rejects non-http(s) URLs fail-closed", async () => {
    const res = await forwardNucleusEnvelopeToPi2Verigate(SAMPLE_ENVELOPE, {
      baseUrl: "file:///etc/passwd",
    });
    expect(res).toEqual({ forwarded: false });
  });

  it("forwards decoded NC2 envelope to Pi 2 /api/verify/envelope and returns receipt metadata", async () => {
    let receivedPath = "";
    let receivedBody: Record<string, unknown> | null = null;

    const srv = http.createServer((req, res) => {
      receivedPath = req.url ?? "";
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        receivedBody = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            receipt: { verdict: "verified", receiptId: "vg-pi2-test-1" },
          }),
        );
      });
    });
    servers.push(srv);
    await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
    const port = (srv.address() as { port: number }).port;

    const res = await forwardNucleusEnvelopeToPi2Verigate(SAMPLE_ENVELOPE, {
      baseUrl: `http://127.0.0.1:${port}/`,
    });
    expect(receivedPath).toBe("/api/verify/envelope");
    expect(receivedBody).toEqual(SAMPLE_ENVELOPE);
    expect(res).toEqual({
      forwarded: true,
      verdict: "verified",
      receiptId: "vg-pi2-test-1",
    });
  });

  it("fails isolated without throwing when Pi 2 is unreachable", async () => {
    const res = await forwardNucleusEnvelopeToPi2Verigate(SAMPLE_ENVELOPE, {
      baseUrl: "http://127.0.0.1:1",
      timeoutMs: 300,
    });
    expect(res.forwarded).toBe(false);
    expect(typeof res.error).toBe("string");
  });
});
