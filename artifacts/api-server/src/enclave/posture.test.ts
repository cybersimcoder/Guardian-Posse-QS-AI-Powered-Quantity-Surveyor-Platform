import { describe, it, expect } from "vitest";
import { renderPostureHtml, type PostureView } from "./posture.js";

const baseView = (over: Partial<PostureView> = {}): PostureView => ({
  generatedAt: "2026-06-05T00:00:00.000Z",
  enclave: {
    offline: true,
    node: "v20.0.0",
    allowlist: ["127.0.0.1"],
    crypto: {
      keyedAlgorithm: "HMAC-SHA256",
      fipsModeRequested: false,
      fipsModeActive: false,
      cmvpValidated: false,
      opensslVersion: "3.0.0",
    },
  },
  egress: { installed: true, blocked: 2, allowed: 5, allowlist: ["127.0.0.1"] },
  monitor: {
    ts: "2026-06-05T00:00:00.000Z",
    ok: true,
    checks: [
      { name: "egress-posture", status: "pass", detail: "guard installed" },
      { name: "sbom-freshness", status: "skip", detail: "no sbom yet" },
    ],
  },
  ...over,
});

describe("renderPostureHtml", () => {
  it("renders each check with its honest status label", () => {
    const html = renderPostureHtml(baseView());
    expect(html).toContain("PASS");
    expect(html).toContain("SKIP");
    expect(html).toContain("egress-posture");
    expect(html).toContain("sbom-freshness");
  });

  it("does NOT paint a green all-pass banner when some checks were skipped", () => {
    // monitor.ok is true (no fails) but a skip is present — must be neutral, not green.
    const html = renderPostureHtml(baseView());
    expect(html).toContain("PARTIAL — SOME CHECKS SKIPPED");
    expect(html).not.toContain("ALL CHECKS PASSED");
  });

  it("shows the green all-pass banner only when every check passed", () => {
    const html = renderPostureHtml(
      baseView({
        monitor: {
          ts: "t",
          ok: true,
          checks: [
            { name: "egress-posture", status: "pass", detail: "ok" },
            { name: "crypto-posture", status: "pass", detail: "ok" },
          ],
        },
      }),
    );
    expect(html).toContain("ALL CHECKS PASSED");
    expect(html).not.toContain("PARTIAL");
  });

  it("shows the attention banner when the monitor reports a failure", () => {
    const html = renderPostureHtml(
      baseView({
        monitor: {
          ts: "t",
          ok: false,
          checks: [{ name: "audit-chain", status: "fail", detail: "broken at id 7" }],
        },
      }),
    );
    expect(html).toContain("ATTENTION");
    expect(html).toContain("FAIL");
    expect(html).not.toContain("NO FAILED CHECKS");
  });

  it("escapes attacker-influenced values (e.g. a denied egress host)", () => {
    const html = renderPostureHtml(
      baseView({
        egress: {
          installed: true,
          blocked: 1,
          allowed: 0,
          allowlist: ["<script>alert(1)</script>"],
        },
      }),
    );
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("does not paint a FIPS pass when FIPS is off", () => {
    const html = renderPostureHtml(baseView());
    expect(html).toContain("NOT FIPS 140-validated");
  });
});
