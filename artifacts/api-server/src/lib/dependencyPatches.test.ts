import express from "express";
import compression from "compression";
import { createServer, get } from "node:http";
import { gunzipSync } from "node:zlib";
import { createRequire } from "node:module";
import nodemailer from "nodemailer";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);

describe("security-patched runtime compatibility", () => {
  it("keeps public IPv4-mapped peers outside loopback trust", () => {
    const trust = require("proxy-addr").compile(["loopback"]);
    expect(trust("127.0.0.1")).toBe(true);
    expect(trust("::ffff:127.0.0.1")).toBe(true);
    expect(trust("203.0.113.20")).toBe(false);
    expect(trust("::ffff:203.0.113.20")).toBe(false);
  });

  it("renders SVG using the patched native Sharp stack", async () => {
    const source = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="16"><rect width="32" height="16" fill="blue"/></svg>');
    const png = await sharp(source).resize(16, 8).png().toBuffer();
    expect(await sharp(png).metadata()).toMatchObject({ format: "png", width: 16, height: 8 });
    expect(sharp.versions.sharp).toBe("0.35.5");
  });

  it("constructs MIME locally with Nodemailer 10 without sending mail", async () => {
    const transport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
    const result = await transport.sendMail({
      from: "fixture@example.test", to: "recipient@example.test",
      subject: "Local compatibility fixture", text: "No SMTP connection is used.",
    });
    expect(Buffer.isBuffer(result.message)).toBe(true);
    expect(result.message.toString()).toContain("Subject: Local compatibility fixture");
    expect(result.message.toString()).toContain("No SMTP connection is used.");
    transport.close();
  });

  it("preserves HTTP gzip roundtrips", async () => {
    const body = "security compatibility fixture ".repeat(200);
    const app = express();
    app.use(compression({ threshold: 0 }));
    app.get("/", (_req, res) => { res.type("text/plain").send(body); });
    const server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw Error("Missing fixture port");
      const result = await new Promise<{ encoding: string | undefined; data: Buffer }>((resolve, reject) => {
        get({ host: "127.0.0.1", port: address.port, headers: { "Accept-Encoding": "gzip" } }, res => {
          const chunks: Buffer[] = [];
          res.on("data", chunk => chunks.push(Buffer.from(chunk)));
          res.on("error", reject);
          res.on("end", () => resolve({ encoding: res.headers["content-encoding"], data: Buffer.concat(chunks) }));
        }).on("error", reject);
      });
      expect(result.encoding).toBe("gzip");
      expect(gunzipSync(result.data).toString()).toBe(body);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
        server.closeAllConnections();
      });
    }
  });
});
