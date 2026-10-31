import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

it("keeps formal and receipt navigation on the local Grid mount with actual routes", () => {
  const source = fs.readFileSync(path.resolve("src/components/EvidenceChainStatus.tsx"), "utf8");
  const router = fs.readFileSync(path.resolve("../guardianposse-grid/src/App.tsx"), "utf8");
  for (const route of ["formal", "receipts"]) {
    expect(source).toContain(`href="/guardianposse-grid/${route}"`);
    expect(router).toContain(`<Route path="/${route}"`);
  }
  expect(source).not.toContain("veri-gate.replit.app");
  expect(source).not.toContain('target="_blank"');
});
