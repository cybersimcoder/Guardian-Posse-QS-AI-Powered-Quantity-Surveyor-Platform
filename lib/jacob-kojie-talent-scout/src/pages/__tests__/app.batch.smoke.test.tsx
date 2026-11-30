/**
 * Batch smoke tests — Talent Scout app pages (authenticated routes)
 *
 * Strategy: import-only smoke test — confirms each page module can be imported
 * without an import-time crash and exports a default React component.
 * We do NOT mount these pages because several contain setInterval polling and
 * direct fetch() calls inside useEffect that outlast jsdom cleanup; the
 * import-only pattern (also used by api-server route smoke tests) is the
 * appropriate tier for complex side-effecting pages.
 *
 * If a page throws at import time (bad module reference, top-level await
 * rejection, etc.) this test will catch it.
 */

import { describe, it, expect } from "vitest";

async function importSmoke(importFn: () => Promise<{ default: unknown }>) {
  const mod = await importFn();
  // Default export must be a callable React component
  expect(typeof mod.default).toBe("function");
}

describe("Talent Scout app pages — batch import smoke tests", () => {
  it("AiRiskRegister exports a default component", () =>
    importSmoke(() => import("../app/AiRiskRegister")));

  it("Calls exports a default component", () =>
    importSmoke(() => import("../app/Calls")));

  it("CandidatePacks exports a default component", () =>
    importSmoke(() => import("../app/CandidatePacks")));

  it("CandidatePack exports a default component", () =>
    importSmoke(() => import("../app/CandidatePack")));

  it("ComplianceBrief exports a default component", () =>
    importSmoke(() => import("../app/ComplianceBrief")));

  it("Feedback exports a default component", () =>
    importSmoke(() => import("../app/Feedback")));

  it("Finder exports a default component", () =>
    importSmoke(() => import("../app/Finder")));

  it("Inbox exports a default component", () =>
    importSmoke(() => import("../app/Inbox")));

  it("MoodBoards exports a default component", () =>
    importSmoke(() => import("../app/MoodBoards")));

  it("MoodBoard exports a default component", () =>
    importSmoke(() => import("../app/MoodBoard")));

  it("Pipeline exports a default component", () =>
    importSmoke(() => import("../app/Pipeline")));

  it("ResumeVault exports a default component", () =>
    importSmoke(() => import("../app/ResumeVault")));

  it("Scorecard exports a default component", () =>
    importSmoke(() => import("../app/Scorecard")));

  it("ScoutDetail exports a default component", () =>
    importSmoke(() => import("../app/ScoutDetail")));

  it("Scouts exports a default component", () =>
    importSmoke(() => import("../app/Scouts")));

  it("Sources exports a default component", () =>
    importSmoke(() => import("../app/Sources")));

  it("SpiderClawDeploy exports a default component", () =>
    importSmoke(() => import("../app/SpiderClawDeploy")));

  it("SpiderClawOps exports a default component", () =>
    importSmoke(() => import("../app/SpiderClawOps")));

  it("SpiderClawPipeline exports a default component", () =>
    importSmoke(() => import("../app/SpiderClawPipeline")));

  it("SpiderClawPosture exports a default component", () =>
    importSmoke(() => import("../app/SpiderClawPosture")));

  it("SpiderClaw exports a default component", () =>
    importSmoke(() => import("../app/SpiderClaw")));
});
