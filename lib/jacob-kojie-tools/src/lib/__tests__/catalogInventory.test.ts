import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CATEGORIES } from "../navCategories";
import { buildCatalogInventory, inventoryIdForRoute } from "../catalogInventory";

describe("Kojie Tools catalog inventory", () => {
  const inventory = buildCatalogInventory();
  const sourceEntries = CATEGORIES.flatMap((category) =>
    (category.tools as Array<{ label?: string; path?: string }>).flatMap((tool) =>
      tool.label && tool.path ? [{ route: tool.path, categoryKey: category.key }] : [],
    ),
  );

  it("represents every catalog entry, including every category placement", () => {
    const representedEntries = inventory.items.flatMap((item) =>
      item.duplicateRoute.entries.map((entry) => ({
        route: item.route,
        categoryKey: entry.categoryKey,
      })),
    );

    const byRouteAndCategory = (left: { route: string; categoryKey: string }, right: { route: string; categoryKey: string }) =>
      `${left.route}\0${left.categoryKey}`.localeCompare(`${right.route}\0${right.categoryKey}`);

    expect(representedEntries.sort(byRouteAndCategory)).toEqual(sourceEntries.sort(byRouteAndCategory));
  });

  it("uses route-derived stable IDs and explicitly records duplicate routes", () => {
    expect(inventory.items.map((item) => item.route)).toEqual(
      [...new Set(sourceEntries.map((entry) => entry.route))].sort(),
    );
    expect(inventory.items.map((item) => item.id)).toEqual(
      inventory.items.map((item) => inventoryIdForRoute(item.route)),
    );
    expect(new Set(inventory.items.map((item) => item.id)).size).toBe(inventory.items.length);

    for (const item of inventory.items) {
      expect(item.duplicateRoute.occurrenceCount).toBe(item.duplicateRoute.entries.length);
      expect(item.duplicateRoute.isDuplicate).toBe(item.duplicateRoute.occurrenceCount > 1);
      expect(item.dependencyClassification).toBe("unverified");
    }
  });

  it("matches the committed archive-ready JSON manifest", () => {
    const manifestPath = resolve(import.meta.dirname, "../../../public/kojie-tools-calculator-inventory.json");
    expect(JSON.parse(readFileSync(manifestPath, "utf8"))).toEqual(inventory);
  });

  it("opens the SovereignPi demo at the Guardian QS root route", () => {
    const demo = CATEGORIES.flatMap((category) => category.tools)
      .find((tool) => tool.label === "SovereignPi Standalone Demo");
    expect(demo?.path).toBe("/guardian-qs/sovereign-pi-demo"); // legacy links still resolve
    expect(demo?.href).toBe("/sovereign-pi-demo");
    const nav = readFileSync(resolve(import.meta.dirname, "../../components/Nav.tsx"), "utf8");
    expect(nav).toContain('path === "/sovereign-pi-demo"');
  });
});