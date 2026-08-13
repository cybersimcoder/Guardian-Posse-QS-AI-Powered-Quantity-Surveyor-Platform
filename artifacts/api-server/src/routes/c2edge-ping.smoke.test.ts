/**
 * Smoke test — GET /api/c2edge/ping
 * C2EH-CR / C2EA-CR · GP-#2020 / GP-#2021
 * Regulatory: NIST SP 800-53 SC-5 (SSRF prevention), CMMC L2 CM.L2-3.4.6
 */
import { describe, it, expect } from "vitest";
import { c2EdgeRouter } from "./c2-edge.js";

describe("c2edge-ping route — module integrity", () => {
  it("exports a callable (Router)", () => {
    expect(typeof c2EdgeRouter).toBe("function");
  });
});
