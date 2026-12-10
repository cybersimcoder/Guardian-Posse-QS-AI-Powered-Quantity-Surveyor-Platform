import { describe, expect, it } from "vitest";

import { buildNuclearReportHtml } from "./openNuclearReport";

describe("buildNuclearReportHtml", () => {
  it("produces an offline-safe, print-ready engineering report", () => {
    const html = buildNuclearReportHtml({
      title: "Dose Assessment Calculation Sheet",
      subtitle: "Daily engineering review",
      standard: "10 CFR 20",
      docNumber: "CALC-2026-09-13-001",
      facility: "Test Facility",
      preparedBy: "Engineer",
      inputs: [
        { label: "Dose rate", value: "2.5", unit: "mrem/hr" },
      ],
      calcChain: [
        { step: "1", formula: "dose = rate × time", result: "5 mrem" },
      ],
      results: [
        { label: "Calculated dose", value: "5", unit: "mrem", status: "PASS" },
      ],
      findings: ["Within the entered administrative limit."],
      references: ["10 CFR 20.1201"],
    });

    expect(html).toContain("@page { size: letter portrait;");
    expect(html).toContain('class="no-print"');
    expect(html).toContain("Calculation Sheet · CALC-2026-09-13-001");
    expect(html).toContain("Verification &amp; Signatures");
    expect(html).toContain("system-ui,-apple-system,'Segoe UI'");
    expect(html).toContain("ui-serif,Georgia,Cambria,'Times New Roman'");
    expect(html).toContain("ui-monospace,SFMono-Regular,Menlo");
    expect(html).not.toMatch(/fonts\.googleapis|Cormorant|Raleway|Space Mono|JetBrains Mono/);
    expect(html).not.toMatch(/[🖨⚠]/u);
  });

  it("escapes user-entered report content", () => {
    const html = buildNuclearReportHtml({
      title: "<script>alert(1)</script>",
      standard: "Standard & Guidance",
      docNumber: "CALC-TEST-002",
      inputs: [{ label: "A < B", value: '"quoted"' }],
      results: [{ label: "Result", value: "1 > 0" }],
    });

    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("Standard &amp; Guidance");
    expect(html).toContain("&quot;quoted&quot;");
  });
});