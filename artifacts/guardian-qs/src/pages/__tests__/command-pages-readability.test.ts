import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const pagesDir = resolve(process.cwd(), "src/pages");

function pageSource(name: string) {
  return readFileSync(resolve(pagesDir, `${name}.tsx`), "utf8");
}

describe("Guardian QS Command pages", () => {
  it("opens LAN Network Analyst on the configured Mac Hub instead of visitor loopback", () => {
    const source = pageSource("LanNetworkAnalyst");

    expect(source).toContain("http://10.0.0.1:5173/lan-network-analyst?autorun=1");
    expect(source).not.toContain("http://127.0.0.1:5173/lan-network-analyst");
  });

  it.each([
    "LocalActionGuard",
    "SovereignExchange",
    "LocalChannelHub",
    "SovereignGovernance",
    "LocalAgentProtocol",
  ])("keeps %s inside the readable Command surface", (page) => {
    expect(pageSource(page)).toMatch(/className="command-readable min-h-screen/);
  });

  it("defines readable replacements for legacy dark slate text", () => {
    const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");

    expect(css).toContain(".command-readable :where(.text-slate-500)");
    expect(css).toContain(".command-readable :where(.text-slate-600)");
    expect(css).toContain(".command-readable :where(.text-slate-700, .text-slate-800)");
    expect(css).toContain(".command-readable .placeholder-slate-700::placeholder");
  });
});