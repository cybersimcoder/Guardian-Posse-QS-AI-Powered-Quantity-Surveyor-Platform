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
  it("blocks private resume originals from generic object upload/download paths", () => {
    for (const path of ["candidate-resumes/private", "/candidate-resumes/private", "CANDIDATE-RESUMES/private",
      "uploads/../candidate-resumes/private", "%63andidate-resumes/private"]) {
      expect(isProtectedPrivateObjectPath(path)).toBe(true);
    }
  });
});
