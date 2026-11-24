import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../../../..");
const oldAddress = /kojie@kojie\.works/i;
const currentAddress = "kojie@guardianposse.com";
// These are identities, provider/sender settings or historical examples, not public contacts.
const retained = new Set([
  "artifacts/guardian-qs/src/pages/KojieHub.tsx",
  "artifacts/guardian-qs/src/components/layout/Sidebar.tsx",
  "artifacts/guardian-qs/src/pages/community.tsx",
  "artifacts/guardian-qs/src/pages/admin.tsx",
  "artifacts/guardian-qs/src/pages/project/intel-notes.tsx",
  "artifacts/guardian-qs/src/pages/site-intelligence.tsx",
]);

function files(dir: string): string[] {
  return readdirSync(resolve(root, dir), { withFileTypes: true }).flatMap(entry => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return files(path);
    return /\.(tsx?|html|txt|mjs)$/.test(path) && !/\.test\./.test(path) ? [path] : [];
  });
}

describe("Published contact contract", () => {
  it("keeps all maintained frontend pages, crawler metadata and reference text free of the old contact", () => {
    const violations: string[] = [];
    for (const product of ["guardianposse-grid", "guardian-qs", "kojie-tools", "kojie-talent-scout", "verified-legal-ai", "guardian-crm", "ai-governance-evidence", "autospec"]) {
      const base = `artifacts/${product}`;
      for (const path of [`${base}/index.html`, ...files(`${base}/src`), ...files(`${base}/public`)]) {
        if (!retained.has(path) && oldAddress.test(readFileSync(resolve(root, path), "utf8"))) violations.push(path);
      }
    }
    expect(violations).toEqual([]);
  });

  it("keeps regenerating contact templates current without changing the outbound sender", () => {
    for (const path of [
      "artifacts/guardianposse-grid/scripts/gen-exec-deck.mjs",
      "scripts/update_briefing_pptx.py",
      "artifacts/guardian-qs/src/lib/export-legal-pdf.ts",
      "artifacts/guardian-qs/src/lib/export-pdf.ts",
      "artifacts/guardian-qs/src/lib/export-reports.ts",
      "artifacts/api-server/src/routes/documents.ts",
      "artifacts/api-server/src/routes/admin-otp.ts",
      "artifacts/api-server/src/services/followupSequencer.ts",
      "desktop/field-toolkit/resources/legal/LICENSE.txt",
      "desktop/field-toolkit/resources/legal/SECURITY-BRIEF.md",
    ]) {
      const source = readFileSync(resolve(root, path), "utf8");
      expect(source, path).toContain(currentAddress);
      expect(source, path).not.toMatch(oldAddress);
    }
    const email = readFileSync(resolve(root, "artifacts/api-server/src/emailService.ts"), "utf8");
    expect(email).toContain("const FROM_ADDRESS = 'Kojie.works <kojie@kojie.works>'");
    expect(email).toContain('href="mailto:kojie@guardianposse.com"');
    expect(email.slice(email.indexOf("Guardian Posse, LLC &nbsp;"))).not.toMatch(oldAddress);
  });

  it("retains the legacy Hub login identity rather than migrating account ownership", () => {
    const hub = readFileSync(resolve(root, "artifacts/guardian-qs/src/pages/KojieHub.tsx"), "utf8");
    expect(hub).toMatch(/const KOJIE_EMAILS = new Set\(\[[\s\S]*?"kojie@kojie\.works"/);
    expect(hub).toContain('"kojie@guardianposse.com"');
  });
});
