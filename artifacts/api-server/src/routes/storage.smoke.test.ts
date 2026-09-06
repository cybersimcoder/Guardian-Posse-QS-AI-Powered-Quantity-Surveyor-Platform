// ── Module-integrity smoke: storage route ─────────────────────────────────────
import { describe, it, expect } from "vitest";
import { isProtectedPrivateObjectPath } from "./storage.js";

describe("storage route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./storage.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof (mod as Record<string, unknown>)[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });
  it("blocks compliance source custody paths before any generic object read", () => {
    expect(isProtectedPrivateObjectPath("compliance-sources/cmmc-l2-rev2/nist/file")).toBe(true);
    expect(isProtectedPrivateObjectPath("/compliance-sources/cmmc-l2-rev2/nist/file")).toBe(true);
    expect(isProtectedPrivateObjectPath("uploads/normal-file")).toBe(false);
  });
});
