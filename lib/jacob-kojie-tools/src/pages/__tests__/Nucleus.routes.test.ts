import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

it("keeps the public Nucleus entry narrowly separate from protected operating paths", () => {
  const app = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
  const publicStart = app.indexOf('if (marketingPath === `${companyBase}/nucleus`)');
  const gateStart = app.indexOf("if (isLocalOperatorAccessEnabled())", publicStart);
  const marketingBranch = app.slice(publicStart, gateStart);
  expect(publicStart).toBeGreaterThan(0);
  expect(marketingBranch).toContain("<KojieNucleus />");
  expect(marketingBranch).not.toMatch(/<Router|<AppInner|<NucleusWorkspaceOperation/);
  expect(app).toContain('detailHref="/sovereign-wl-composer/launch"');
  expect(app.slice(gateStart)).toContain("<SiteAuthGate>");
});
