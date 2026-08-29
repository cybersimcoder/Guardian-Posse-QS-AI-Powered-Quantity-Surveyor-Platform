import { describe, expect, it } from "vitest";
import { buildCyberPostureDocument, mapCyberDocumentToControls } from "./cyberdoc-control-map.js";

describe("CyberDoc posture document control mapping", () => {
  const fixture = [
    "ICS cybersecurity policy for the plant control network.",
    "SR-1.1 human user identification and authentication uses unique accounts.",
    "Network segmentation separates zones and conduits behind a firewall.",
    "Audit logging records security events and continuous monitoring detects unauthorized activity.",
    "The vulnerability assessment found a gap: incident response is not implemented.",
    "NIST SP 800-82 AC-2 account management and IR-4 incident handling are required.",
  ].join(" ");

  it("maps uploaded evidence to named IEC 62443 and NIST SP 800-82 controls", () => {
    const mappings = mapCyberDocumentToControls(fixture);
    expect(mappings.some(m => m.framework === "IEC 62443" && m.controlId === "SR-1.1")).toBe(true);
    expect(mappings.some(m => m.framework === "IEC 62443" && m.controlId === "SR-5.1")).toBe(true);
    expect(mappings.some(m => m.framework === "NIST SP 800-82" && m.controlId === "AC-2")).toBe(true);
    expect(mappings.some(m => m.framework === "NIST SP 800-82" && m.controlId === "IR-4")).toBe(true);
    expect(mappings.every(m => m.evidence.length > 0 && m.basis.length > 0)).toBe(true);
    expect(mappings.some(m => m.status === "gap-indicated")).toBe(true);
  });

  it("creates a posture document tied to the source fingerprint and reports coverage", () => {
    const posture = buildCyberPostureDocument({
      docId: "cdoc-proof",
      docName: "ics-policy.txt",
      fingerprint: "a".repeat(64),
      submittedAt: "2026-08-28T12:00:00.000Z",
      text: fixture,
    });
    expect(posture.documentType).toBe("Cybersecurity Posture Document");
    expect(posture.sourceDocument).toEqual({
      docId: "cdoc-proof",
      docName: "ics-policy.txt",
      fingerprint: "a".repeat(64),
    });
    expect(posture.coverage.mappedControls).toBe(posture.controlMappings.length);
    expect(posture.coverage.frameworksCovered).toBe(2);
    expect(posture.limitations.length).toBeGreaterThan(0);
  });
});