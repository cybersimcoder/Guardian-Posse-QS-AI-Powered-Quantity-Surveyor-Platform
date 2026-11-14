import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";

const authState = { userEmail: "" as string, userId: "test-owner", authSource: "clerk", get isSignedIn() { return !!this.userEmail; } };
vi.mock("@/lib/authContext", () => ({ useAuth: () => authState }));
vi.mock("@workspace/api-client-react", () => ({
  getListProjectsQueryKey: () => ["/api/projects"],
  useListProjects: (opts: { query: { enabled: boolean } }) =>
    opts.query.enabled
      ? { data: [{ id: 7, name: "Elk Creek FSS" }], isLoading: false }
      : { data: undefined, isLoading: false },
}));

import { StartHere } from "./StartHere";
import { START_PROJECT_HREF, consumeStartProjectIntent } from "@/lib/startProjectIntent";

describe("StartHere project-first entry", () => {
  afterEach(() => cleanup());
  beforeEach(() => { authState.userEmail = ""; sessionStorage.clear(); });

  it("puts start-project and existing-project before demo/browse/call links", () => {
    render(<StartHere onBrowse={() => {}} />);
    const ids = Array.from(document.querySelectorAll("[data-testid^='link-']")).map((e) => e.getAttribute("data-testid"));
    expect(ids.indexOf("link-start-project")).toBe(0);
    expect(ids.indexOf("link-open-existing-project")).toBe(1);
    expect(ids.indexOf("link-start-radiological-demo")).toBeGreaterThan(1);
    expect(ids).toContain("link-start-browse");
    expect(ids).toContain("link-start-calendly");
  });

  it("start CTA targets the dashboard create deep link and records intent across sign-in", () => {
    render(<StartHere onBrowse={() => {}} />);
    const cta = screen.getByTestId("link-start-project");
    expect(cta.getAttribute("href")).toBe(START_PROJECT_HREF);
    expect(screen.getByTestId("link-open-existing-project").getAttribute("href")).toBe("/dashboard");
    fireEvent.click(cta);
    expect(consumeStartProjectIntent("")).toBe(true);
    expect(consumeStartProjectIntent("")).toBe(false);
  });

  it("deep-link query alone triggers the create intent", () => {
    expect(consumeStartProjectIntent("?start=project")).toBe(true);
    expect(consumeStartProjectIntent("?start=other")).toBe(false);
  });

  it("lists owner-scoped recent projects only when signed in", () => {
    const { unmount } = render(<StartHere onBrowse={() => {}} />);
    expect(screen.queryByTestId("start-recent-projects")).toBeNull();
    unmount();
    authState.userEmail = "owner@example.com";
    render(<StartHere onBrowse={() => {}} />);
    expect(screen.getByTestId("link-recent-project-7").getAttribute("href")).toBe("/projects/7");
  });

  it("uses safe wording: no auto-ingest or consensus-as-authority promises", () => {
    render(<StartHere onBrowse={() => {}} />);
    const text = document.body.textContent ?? "";
    expect(text).toMatch(/Not every app imports data automatically/);
    expect(text).toMatch(/not permission to execute/);
    expect(text).not.toMatch(/(?<!not )every app (automatically )?(ingests|imports)/i);
    expect(text).not.toMatch(/consensus (authorizes|executes)/i);
  });
});

describe("hub hero ordering", () => {
  it("hero prioritizes real projects without the removed demo, and StartHere follows the hero", () => {
    const src = readFileSync(path.resolve(__dirname, "../../pages/hub.tsx"), "utf8");
    const start = src.indexOf('data-testid="hero-start-project"');
    expect(start).toBeGreaterThan(-1);
    expect(start).toBeLessThan(src.indexOf('data-testid="hero-open-project"'));
    expect(src).not.toContain('data-testid="hero-radiological-demo"');
    expect(src).not.toContain('data-testid="hero-demo-qualifier"');
    expect(src.indexOf("<StartHere")).toBeGreaterThan(src.indexOf('data-testid="landing-hero"'));
    expect(src.indexOf("<StartHere")).toBeLessThan(src.indexOf('data-testid="home-pillars"'));
  });

  it("dashboard consumes the start-project intent to open the real create dialog", () => {
    const src = readFileSync(path.resolve(__dirname, "../../pages/dashboard.tsx"), "utf8");
    expect(src).toMatch(/consumeStartProjectIntent\(\)\)\s*\{\s*setShowNewProject\(true\)/);
    expect(src).toContain("<NewProjectModal");
  });
});
