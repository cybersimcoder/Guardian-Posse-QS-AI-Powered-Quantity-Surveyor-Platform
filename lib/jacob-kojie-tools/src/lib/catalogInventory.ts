import { CATEGORIES } from "./navCategories";

export const CATALOG_INVENTORY_SCHEMA_VERSION = 1;
export const CATALOG_INVENTORY_DEPENDENCY_CLASSIFICATION = "unverified" as const;

export type CatalogCategory = {
  key: string;
  label: string;
};

export type CatalogSourceEntry = {
  categoryKey: string;
  categoryLabel: string;
  label: string;
  description: string;
};

export type CatalogInventoryItem = {
  id: string;
  route: string;
  label: string;
  description: string;
  categoryKey: string;
  categoryLabel: string;
  categories: CatalogCategory[];
  dependencyClassification: typeof CATALOG_INVENTORY_DEPENDENCY_CLASSIFICATION;
  duplicateRoute: {
    isDuplicate: boolean;
    occurrenceCount: number;
    entries: CatalogSourceEntry[];
  };
};

export type CatalogInventory = {
  schemaVersion: number;
  source: string;
  dependencyClassification: typeof CATALOG_INVENTORY_DEPENDENCY_CLASSIFICATION;
  items: CatalogInventoryItem[];
};

type NavigationTool = {
  label?: string;
  path?: string;
  desc?: string;
};

/**
 * Converts a route to an opaque-but-readable identifier. The identifier derives
 * only from the route, so changing a label or category cannot change it.
 */
export function inventoryIdForRoute(route: string): string {
  return `kojie-tools.route.${route.replace(/^\//, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase()}`;
}

export function buildCatalogInventory(): CatalogInventory {
  const byRoute = new Map<string, CatalogSourceEntry[]>();

  for (const category of CATEGORIES) {
    const tools = (category.tools ?? []) as NavigationTool[];
    for (const tool of tools) {
      // Header-only navigation entries are not catalog items.
      if (!tool.label || !tool.path) continue;

      const entries = byRoute.get(tool.path) ?? [];
      entries.push({
        categoryKey: category.key,
        categoryLabel: category.label,
        label: tool.label,
        description: tool.desc ?? "",
      });
      byRoute.set(tool.path, entries);
    }
  }

  const items = [...byRoute.entries()]
    .map(([route, entries]) => {
      const canonical = entries[0];
      const categories = entries.reduce<CatalogCategory[]>((result, entry) => {
        if (!result.some((category) => category.key === entry.categoryKey)) {
          result.push({ key: entry.categoryKey, label: entry.categoryLabel });
        }
        return result;
      }, []);

      return {
        id: inventoryIdForRoute(route),
        route,
        label: canonical.label,
        description: canonical.description,
        categoryKey: canonical.categoryKey,
        categoryLabel: canonical.categoryLabel,
        categories,
        dependencyClassification: CATALOG_INVENTORY_DEPENDENCY_CLASSIFICATION,
        duplicateRoute: {
          isDuplicate: entries.length > 1,
          occurrenceCount: entries.length,
          entries,
        },
      };
    })
    .sort((a, b) => a.route.localeCompare(b.route));

  return {
    schemaVersion: CATALOG_INVENTORY_SCHEMA_VERSION,
    source: "src/lib/navCategories.ts",
    dependencyClassification: CATALOG_INVENTORY_DEPENDENCY_CLASSIFICATION,
    items,
  };
}

export const KOJIE_TOOLS_UNIQUE_ROUTE_COUNT = buildCatalogInventory().items.length;