import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/export-legal-pdf", () => ({ exportLegalPDF: vi.fn() }));
import Legal from "../legal";
afterEach(cleanup);
describe("Nucleus / PCM legal installation notice", () => {
  it("shows local telemetry, privacy and raw-retaining codec disclosures", () => {
    window.history.replaceState({}, "", "/legal?tab=privacy");
    render(<Legal />);
    expect(screen.getByRole("heading", { name: "Nucleus / PCM Sovereign Installation Supplement" })).toBeTruthy();
    expect(screen.getByText(/Lossless compression, codewords, Base64 and checksums are not encryption/)).toBeTruthy();
    expect(screen.getByText(/optional receipt mirroring is a separate configured destination/)).toBeTruthy();
  });
  it("shows terms with production gates and distinguishes codec success from PCM approval", () => {
    window.history.replaceState({}, "", "/legal?tab=privacy");
    render(<Legal />);
    fireEvent.click(screen.getByRole("button", { name: "Terms of Service" }));
    expect(screen.getByText(/A codec roundtrip or local hash chain alone is not PCM approval/)).toBeTruthy();
    expect(screen.getByText(/Updating installer or agent instructions is not model training/i)).toBeTruthy();
  });
});
