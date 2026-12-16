// categoryMeta.ts — shared category + tool index
// Derived from navCategories.ts; tools use `slug` (path without leading /)
// so ToolsMenu, NavSearch, and any other consumer can import from one place.

import { KOJIE_NAV_CATEGORIES as CATEGORIES } from "@/lib/navCategories";

export type CategoryTool = {
  slug: string;
  label: string;
  desc?: string;
  hot?: boolean;
};

export type CategoryMeta = {
  key: string;
  label: string;
  fullLabel?: string;
  twoCol?: boolean;
  tools: CategoryTool[];
};

/**
 * CATEGORY_META — all tool categories with slug-based tool references.
 * Filters out header-only pseudo-entries (no label or path).
 */
export const CATEGORY_META: CategoryMeta[] = CATEGORIES.map(cat => ({
  key: cat.key,
  label: cat.label,
  fullLabel: (cat as any).fullLabel ?? cat.label,
  twoCol: (cat as any).twoCol ?? false,
  tools: ((cat as any).tools ?? [])
    .filter((t: any) => t.label && t.path)
    .map((t: any) => ({
      slug: (t.path as string).replace(/^\//, ""),
      label: t.label as string,
      desc: (t.desc as string | undefined) ?? "",
      hot: (t.hot as boolean | undefined) ?? false,
    })),
}));
