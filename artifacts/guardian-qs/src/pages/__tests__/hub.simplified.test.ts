import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PRODUCTS, FOCUS_PRODUCT_IDS } from "../Products";
import { DESTINATION_GROUPS } from "../../components/home/ecosystemData";

const hub = readFileSync(join(process.cwd(), "src/pages/hub.tsx"), "utf8");

describe("simplified public home", () => {
  it("keeps live evidence link, composer launch link and modal wiring", () => {
    expect(hub).toContain('data-testid="link-ai-governance-evidence"');
    expect(hub).toContain("/ai-governance-evidence/");
    expect(hub).toContain('href={resolveHubUrl("/sovereign-wl-composer/launch")}');
    expect(hub).toContain("Customer workspaces");
    expect(hub).toContain("setGovModalOpen(true)");
    expect(hub).toContain("setDemoOpen(true)");
    expect(hub).toContain("<GpStackModal");
  });
  it("keeps both pillars and exposes operational navigation by default", () => {
    expect(hub).toContain("{showLibrary && (");
    expect(hub).toContain("useState(true)");
    expect(hub).toContain("<EcosystemDirectory");
    const destinations = DESTINATION_GROUPS.flatMap(group => group.items);
    expect(destinations.find(item => item.label === "MARSSIM")?.href).toBe("/kojie-tools/marssim-software");
    expect(destinations.find(item => item.label === "Talent Scout")?.href).toBe("/talent-scout/");
    expect(hub).toContain("AI Governance");
    expect(hub).toContain("AI Cybersecurity");
  });
  it("catalogue focus ids exist and full inventory is retained", () => {
    const ids = new Set(PRODUCTS.map(p => p.id));
    for (const id of FOCUS_PRODUCT_IDS) expect(ids.has(id)).toBe(true);
    expect(PRODUCTS.length).toBeGreaterThan(FOCUS_PRODUCT_IDS.length);
    expect(PRODUCTS.every(product => product.group !== ("free" as string))).toBe(true);
    expect(PRODUCTS.find(product => product.id === "kojie-free")?.badge).toBe("Paid License");
  });
});
