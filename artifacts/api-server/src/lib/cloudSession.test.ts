import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { Request } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sdk = vi.hoisted(() => ({ getAuth: vi.fn() }));
vi.mock("@clerk/express", () => ({ getAuth: sdk.getAuth }));
import { getCloudSession } from "./cloudSession.js";

beforeEach(() => {
  sdk.getAuth.mockReset();
  vi.stubEnv("GP_AUTH_MODE", "local");
});
afterEach(() => vi.unstubAllEnvs());

describe("offline/cloud identity separation", () => {
  it.each(["", "unused-retained-cloud-configuration"])(
    "never reads Clerk sessions in explicit local mode with key %s", key => {
      vi.stubEnv("CLERK_SECRET_KEY", key);
      vi.stubEnv("CLERK_PUBLISHABLE_KEY", "");
      sdk.getAuth.mockImplementation(() => { throw Error("Missing publishableKey"); });
      for (const headers of [
        {}, { authorization: "Bearer forged" }, { cookie: "__session=synthetic" },
        { "x-user-email": "cloud-admin@example.test" },
      ]) {
        const req = { headers, platformUserId: "local-person", platformRole: "superAdmin" } as unknown as Request;
        expect(getCloudSession(req)).toEqual({ userId: null, sessionClaims: null });
      }
      expect(sdk.getAuth).not.toHaveBeenCalled();
    },
  );

  it("does not infer local mode from missing keys or request claims", () => {
    vi.stubEnv("GP_AUTH_MODE", "");
    vi.stubEnv("CLERK_SECRET_KEY", "");
    const req = { headers: { "x-gp-auth-mode": "local" } } as unknown as Request;
    sdk.getAuth.mockImplementation(() => { throw Error("Hosted authentication unavailable"); });
    expect(() => getCloudSession(req)).toThrow("Hosted authentication unavailable");
    expect(sdk.getAuth).toHaveBeenCalledWith(req);
  });

  it("preserves the hosted verified session object unchanged", () => {
    vi.stubEnv("GP_AUTH_MODE", "clerk");
    const verified = { userId: "verified-cloud-user", sessionClaims: { userId: "verified-cloud-user" } };
    sdk.getAuth.mockReturnValue(verified);
    const req = {} as Request;
    expect(getCloudSession(req)).toBe(verified);
    expect(sdk.getAuth).toHaveBeenCalledOnce();
  });
});

describe("API-wide offline Clerk regression guard", () => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  function sources(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(item => {
      const file = path.join(dir, item.name);
      return item.isDirectory() ? sources(file) :
        item.name.endsWith(".ts") && !/\.(test|spec)\./.test(item.name) ? [file] : [];
    });
  }
  it("routes every SDK session read through the offline-aware adapter", () => {
    const violations = sources(root).filter(file => {
      if (file === path.join(root, "lib/cloudSession.ts")) return false;
      const text = fs.readFileSync(file, "utf8");
      return [...text.matchAll(/import\s*\{([^}]+)\}\s*from\s*["']@clerk\/express["']/g)]
        .some(match => /\bgetAuth\b/.test(match[1]!)) ||
        /import\s*\(\s*["']@clerk\/express["']\s*\)/.test(text) ||
        /import\s+\*\s+as\s+\w+\s+from\s*["']@clerk\/express["']/.test(text);
    }).map(file => path.relative(root, file));
    expect(violations).toEqual([]);
  });

  it("keeps explicit offline handling before both application Clerk invocations", () => {
    const app = fs.readFileSync(path.join(root, "app.ts"), "utf8");
    const decorations = [...app.matchAll(/return \(clerkMiddleware\(/g)];
    const localGates = [...app.matchAll(/if \(skipOfflineClerkDecoration\(req, res, next\)\) return;/g)];
    expect(decorations).toHaveLength(2);
    expect(localGates).toHaveLength(2);
    for (let i = 0; i < 2; i++) {
      expect(localGates[i]!.index!).toBeLessThan(decorations[i]!.index!);
      if (i > 0) expect(localGates[i]!.index!).toBeGreaterThan(decorations[i - 1]!.index!);
    }
  });

  it("keeps the separate pilot fail-closed without bypassing offline identity separation", () => {
    const pilot = fs.readFileSync(path.join(root, "white-label-pilot/start.ts"), "utf8");
    expect(pilot).toContain("const auth = getCloudSession(req)");
    expect(pilot).toContain('res.status(403).json({ error: "pilot_installation_closed" })');
    expect(pilot).toContain("authorizedParties: [`https://${initial.host}`]");
    expect(pilot).toContain("auth.sessionClaims?.azp !== `https://${initial.host}`");
    expect(pilot).toContain('email?.verification?.status !== "verified"');
  });
  it("keeps the document-only deployment hosted-only without local identity adoption", () => {
    const document = fs.readFileSync(path.join(root, "white-label-pilot/documents/start.ts"), "utf8");
    expect(document).toContain("const auth = getCloudSession(req)");
    expect(document).toContain('process.env.GP_AUTH_MODE?.trim() === "local"');
    expect(document).toContain("Document deployment requires hosted Clerk identity");
    expect(document).toContain("authorizedParties: [`https://${initial.host}`]");
    expect(document).toContain("auth.sessionClaims?.azp !== `https://${initial.host}`");
    expect(document).toContain('email?.verification?.status === "verified"');
    expect(document).not.toContain("platformUserId");
  });
});
