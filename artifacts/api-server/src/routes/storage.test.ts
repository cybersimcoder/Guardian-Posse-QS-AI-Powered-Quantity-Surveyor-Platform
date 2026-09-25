import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express, { type NextFunction, type Request, type Response } from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

const storageMocks = vi.hoisted(() => ({
  getObjectEntityFile: vi.fn(),
  downloadObject: vi.fn(),
  searchPublicObject: vi.fn(),
  getObjectEntityUploadURL: vi.fn(async () => "https://storage.example/signed/uploads/object-id"),
  normalizeObjectEntityPath: vi.fn(() => "/objects/uploads/object-id"),
}));

vi.mock("../lib/objectStorage.js", () => ({
  ObjectStorageService: class {
    getObjectEntityFile(...args: unknown[]) {
      return storageMocks.getObjectEntityFile(...args);
    }
    downloadObject(...args: unknown[]) {
      return storageMocks.downloadObject(...args);
    }
    searchPublicObject(...args: unknown[]) {
      return storageMocks.searchPublicObject(...args);
    }
    getObjectEntityUploadURL(...args: unknown[]) {
      return storageMocks.getObjectEntityUploadURL(...args);
    }
    normalizeObjectEntityPath(...args: unknown[]) {
      return storageMocks.normalizeObjectEntityPath(...args);
    }
  },
  ObjectNotFoundError: class ObjectNotFoundError extends Error {},
}));

const { default: storageRouter, isProtectedPrivateObjectPath } = await import("./storage.js");
let server: http.Server;
let baseUrl: string;

beforeEach(() => {
  vi.clearAllMocks();
});

function createApp() {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    (req as Request & { principal?: string }).principal = req.header("x-test-role") ?? "anonymous";
    next();
  });
  app.use(storageRouter);
  return app;
}

beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

describe("generic storage route protection for owner-bound Pi2 captures", () => {
  it("blocks direct, encoded, multiply-encoded, slash-variant, and traversal-normalized paths for every caller role", async () => {
    const objectPaths = [
      "pi2-captures/owner-hash/campaign-hash/capture-id",
      "%70i2-captures/owner-hash/capture-id",
      "pi2-captures%2Fowner-hash%2Fcapture-id",
      "pi2-captures%252Fowner-hash%252Fcapture-id",
      "misc%2F..%2Fpi2-captures%2Fowner-hash%2Fcapture-id",
      "misc%5c..%5cpi2-captures%5cowner-hash%5ccapture-id",
    ];
    const roles = ["anonymous", "customer", "operator", "superadmin"];
    for (const role of roles) {
      for (const objectPath of objectPaths) {
        for (const route of ["objects", "public-objects"]) {
          const requestPath = `/storage/${route}/${objectPath}`;
          const response = await fetch(`${baseUrl}${requestPath}`, {
            headers: { "x-test-role": role },
          });
          expect(response.status, `${role} could fetch ${requestPath}`).toBe(403);
        }
      }
    }
    expect(storageMocks.getObjectEntityFile).not.toHaveBeenCalled();
    expect(storageMocks.downloadObject).not.toHaveBeenCalled();
    expect(storageMocks.searchPublicObject).not.toHaveBeenCalled();
  });

  it("rejects malformed or deeply encoded escape paths closed", () => {
    expect(isProtectedPrivateObjectPath("pi2-captures/capture-id")).toBe(true);
    const deeplyEncoded = Array.from({ length: 10 }).reduce(
      (value) => encodeURIComponent(value),
      "pi2-captures/capture-id",
    );
    expect(isProtectedPrivateObjectPath(deeplyEncoded)).toBe(true);
    expect(isProtectedPrivateObjectPath("pi2-captures%ZZ/capture-id")).toBe(true);
  });

  it("keeps the generic presigned uploader scoped to its uploads prefix", async () => {
    const response = await fetch(`${baseUrl}/storage/uploads/request-url`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "capture.pcap", size: 32, contentType: "application/octet-stream" }),
    });
    expect(response.status).toBe(200);
    const result = await response.json() as { objectPath: string };
    expect(result.objectPath).toBe("/objects/uploads/object-id");
    expect(result.objectPath).not.toContain("pi2-captures");
    expect(storageMocks.getObjectEntityUploadURL).toHaveBeenCalledTimes(1);
    expect(storageMocks.getObjectEntityUploadURL).toHaveBeenCalledWith();
  });

  it("withholds a presigned URL if its normalized target enters a protected prefix", async () => {
    storageMocks.normalizeObjectEntityPath.mockReturnValueOnce("/objects/pi2-captures/capture-id");
    const response = await fetch(`${baseUrl}/storage/uploads/request-url`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "capture.pcap", size: 32, contentType: "application/octet-stream" }),
    });
    expect(response.status).toBe(500);
    const body = await response.json() as Record<string, unknown>;
    expect(body).not.toHaveProperty("uploadURL");
  });
});