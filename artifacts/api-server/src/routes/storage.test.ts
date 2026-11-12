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

  it("never exposes air-monitoring originals or staging through generic storage routes", async () => {
    for (const value of [
      "air-monitoring/source-id", "air-monitoring/staging/source-id",
      "AIR-MONITORING/source-id", "air-monitoring%2fstaging%2fsource-id",
      "air-monitoring%252fsource-id", "uploads/../air-monitoring/source-id",
    ]) {
      expect(isProtectedPrivateObjectPath(value)).toBe(true);
      for (const route of ["objects", "public-objects"]) {
        const response = await fetch(`${baseUrl}/storage/${route}/${value}`, { headers: { "x-test-role": "superadmin" } });
        expect(response.status).toBe(403);
      }
    }
    expect(storageMocks.getObjectEntityFile).not.toHaveBeenCalled();
    expect(storageMocks.searchPublicObject).not.toHaveBeenCalled();
  });

  it("never serves audit evidence archives through generic storage paths", async () => {
    for (const value of ["audit-evidence/scope/id.json", "AUDIT-EVIDENCE/scope/id.json",
      "audit-evidence%2fscope%2fid.json", "audit-evidence%252fscope%252fid.json", "uploads/../audit-evidence/scope/id.json"]) {
      expect(isProtectedPrivateObjectPath(value)).toBe(true);
      for (const route of ["objects", "public-objects"]) {
        expect((await fetch(`${baseUrl}/storage/${route}/${value}`, { headers: { "x-test-role": "superadmin" } })).status).toBe(403);
      }
    }
    expect(storageMocks.getObjectEntityFile).not.toHaveBeenCalled(); expect(storageMocks.searchPublicObject).not.toHaveBeenCalled();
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

describe("generic storage route protection for white-label logos", () => {
  it("denies a known private logo path to an authorized generic bearer caller", async () => {
    const response = await fetch(`${baseUrl}/storage/objects/white-label-logos/customer-a/logo.png`, {
      headers: {
        authorization: "Bearer authorized-generic-jwt",
        "x-test-role": "superadmin",
      },
    });
    expect(response.status).toBe(403);
    expect(storageMocks.getObjectEntityFile).not.toHaveBeenCalled();
    expect(storageMocks.downloadObject).not.toHaveBeenCalled();
  });

  it("blocks public, case-alternate, encoded, and traversal logo paths", async () => {
    const objectPaths = [
      "white-label-logos/customer-a/logo.png",
      "WHITE-LABEL-LOGOS/customer-a/logo.png",
      "%77hite-label-logos/customer-a/logo.png",
      "white-label-logos%2Fcustomer-a%2Flogo.png",
      "white-label-logos%252Fcustomer-a%252Flogo.png",
      "misc%2F..%2Fwhite-label-logos%2Fcustomer-a%2Flogo.png",
      "misc%5c..%5cWHITE-LABEL-LOGOS%5ccustomer-a%5clogo.png",
    ];

    for (const objectPath of objectPaths) {
      const privateResponse = await fetch(`${baseUrl}/storage/objects/${objectPath}`);
      const publicResponse = await fetch(`${baseUrl}/storage/public-objects/${objectPath}`);
      expect(privateResponse.status, objectPath).toBe(403);
      expect(publicResponse.status, objectPath).toBe(403);
    }
    expect(storageMocks.getObjectEntityFile).not.toHaveBeenCalled();
    expect(storageMocks.downloadObject).not.toHaveBeenCalled();
    expect(storageMocks.searchPublicObject).not.toHaveBeenCalled();
  });

  it("does not issue a generic upload URL if normalization resolves into the logo prefix", async () => {
    storageMocks.normalizeObjectEntityPath.mockReturnValueOnce("/objects/WHITE-LABEL-LOGOS/customer-a/logo.png");
    const response = await fetch(`${baseUrl}/storage/uploads/request-url`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "logo.png", size: 32, contentType: "image/png" }),
    });
    expect(response.status).toBe(500);
    const body = await response.json() as Record<string, unknown>;
    expect(body).not.toHaveProperty("uploadURL");
  });

  it("continues to serve ordinary private and public storage objects", async () => {
    const ordinaryFile = {};
    storageMocks.getObjectEntityFile.mockResolvedValueOnce(ordinaryFile);
    storageMocks.downloadObject.mockResolvedValueOnce(new Response("private bytes", { status: 200 }));
    storageMocks.searchPublicObject.mockResolvedValueOnce(ordinaryFile);
    storageMocks.downloadObject.mockResolvedValueOnce(new Response("public bytes", { status: 200 }));

    const privateResponse = await fetch(`${baseUrl}/storage/objects/uploads/ordinary-file`);
    const publicResponse = await fetch(`${baseUrl}/storage/public-objects/site/ordinary-file`);
    expect(privateResponse.status).toBe(200);
    expect(await privateResponse.text()).toBe("private bytes");
    expect(publicResponse.status).toBe(200);
    expect(await publicResponse.text()).toBe("public bytes");
    expect(storageMocks.getObjectEntityFile).toHaveBeenCalledWith("/objects/uploads/ordinary-file");
    expect(storageMocks.searchPublicObject).toHaveBeenCalledWith("site/ordinary-file");
    expect(storageMocks.downloadObject).toHaveBeenCalledTimes(2);
  });
});