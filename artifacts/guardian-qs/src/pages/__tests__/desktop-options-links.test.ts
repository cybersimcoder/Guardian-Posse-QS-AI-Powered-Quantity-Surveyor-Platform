import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { workspaceHref } from "../../../../../lib/jacob-lsoa-desktop-agent/src/lib/workspace-href";

describe("desktop guide workspace links", () => {
  it.each(["/lsoa-desktop-agent", "/lsoa-desktop-agent/", "/lsoa-desktop-agent/console"])(
    "keeps root-host links on the host from %s", pathname => {
      expect(workspaceHref("/full-hub-install", pathname)).toBe("/full-hub-install");
      expect(workspaceHref("/api/lsoa/install.sh", pathname)).toBe("/api/lsoa/install.sh");
    },
  );
  it.each(["/customer-a/lsoa-desktop-agent", "/customer-a/lsoa-desktop-agent/", "/customer-a/lsoa-desktop-agent/console"])(
    "retains the outer deployment prefix from %s", pathname => {
      expect(workspaceHref("/full-hub-install", pathname)).toBe("/customer-a/full-hub-install");
      expect(workspaceHref("/api/lsoa/install.ps1", pathname)).toBe("/customer-a/api/lsoa/install.ps1");
      expect(workspaceHref("/lsoa-desktop-agent/console", pathname)).toBe("/customer-a/lsoa-desktop-agent/console");
    },
  );
  it("does not mistake a partial module name for its route", () => {
    expect(workspaceHref("/products", "/not-lsoa-desktop-agent/")).toBe("/products");
    expect(workspaceHref("/products", "/")).toBe("/products");
  });
  it("states the missing full-app release before the desktop guide headline", () => {
    const source = readFileSync(path.resolve(process.cwd(), "../../lib/jacob-lsoa-desktop-agent/src/pages/home.tsx"), "utf8");
    const notice = source.indexOf("Signed full-app download is not available here");
    expect(notice).toBeGreaterThan(-1);
    expect(notice).toBeLessThan(source.indexOf("<h1"));
    expect(source).toContain("prerequisite scripts below are not the desktop app");
  });
});
