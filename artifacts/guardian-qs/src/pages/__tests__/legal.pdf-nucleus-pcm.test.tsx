import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import notice from "@/lib/nucleus-pcm-installation-notice.json";
const capture = vi.hoisted(() => ({ text: [] as string[], body: [] as string[], bodyY: [] as number[], file: "", pages: 1, font: 0 }));
vi.mock("jspdf", () => ({
  jsPDF: function () {
    const methods: Record<string, unknown> = {
      internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 } },
      getNumberOfPages: () => capture.pages,
      addPage: () => { capture.pages++; },
      splitTextToSize: (text: string) => text.match(/.{1,70}/g) ?? [],
      setFontSize: (font: number) => { capture.font = font; },
      text: (text: string, _x: number, y: number) => {
        capture.text.push(text);
        if (capture.font === 8) { capture.body.push(text); capture.bodyY.push(y); }
      },
      save: (file: string) => { capture.file = file; },
    };
    return new Proxy(methods, { get: (obj, key: string) => obj[key] ?? (() => {}) });
  },
}));
import Legal from "../legal";
import { exportLegalPDF } from "@/lib/export-legal-pdf";
afterEach(cleanup);
beforeEach(() => { capture.text = []; capture.body = []; capture.bodyY = []; capture.file = ""; capture.pages = 1; capture.font = 0; });
describe("privacy and terms PDF delivery", () => {
  for (const tab of ["privacy", "terms"] as const) {
    it(`exports every ${tab} supplement paragraph and current version, not the legacy project summary`, () => {
      window.history.replaceState({}, "", `/legal?tab=${tab}`);
      render(<Legal />);
      fireEvent.click(screen.getByRole("button", { name: "Export PDF" }));
      const output = capture.text.join("");
      expect(output).toContain(notice.version);
      for (const paragraph of notice[tab]) expect(capture.body.join("")).toContain(paragraph);
      expect(output).toContain("23 November 2026");
      expect(capture.file).toContain("v4.14.0");
      expect(output).toContain(tab === "privacy" ? "Private Access and Hosting" : "Private Access and Restricted Data");
      expect(output).toContain("VPN");
      expect(output).not.toContain("WCOC Elk Creek");
      expect(output).not.toContain("Kansas Law / KDHE");
      expect(capture.pages).toBeGreaterThan(1);
      expect(Math.max(...capture.bodyY)).toBeLessThanOrEqual(255);
    });
  }
  it("refuses missing or mismatched policy instead of exporting a stale summary", () => {
    expect(() => exportLegalPDF("privacy")).toThrow(/refusing a stale PDF/);
    window.history.replaceState({}, "", "/legal?tab=privacy");
    render(<Legal />);
    expect(() => exportLegalPDF("terms")).toThrow(/refusing a stale PDF/);
  });
});
