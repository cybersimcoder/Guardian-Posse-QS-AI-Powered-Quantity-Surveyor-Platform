/**
 * CODE_REGISTRY cross-chain color sync test
 *
 * PsyChain.tsx holds a central CODE_REGISTRY that includes entries for
 * FAM-CIED, FAM-CGM, and FAM-BCI — the same families that CiedChain,
 * CgmChain, and BciChain each define in their own local CODE_REGISTRY.
 *
 * This test ensures that whenever both PsyChain and a sibling chain define
 * the same family, their `color` fields are identical, so the cross-chain
 * medical-code panel in PsyChain always renders with each family's canonical
 * brand color and never silently drifts.
 */

import { describe, it, expect } from "vitest";
import { CODE_REGISTRY as PSY_REGISTRY } from "./PsyChain";
import { CODE_REGISTRY as CIED_REGISTRY } from "./CiedChain";
import { CODE_REGISTRY as CGM_REGISTRY } from "./CgmChain";
import { CODE_REGISTRY as BCI_REGISTRY } from "./BciChain";

const SIBLING_REGISTRIES = [
  { name: "CiedChain", registry: CIED_REGISTRY },
  { name: "CgmChain",  registry: CGM_REGISTRY },
  { name: "BciChain",  registry: BCI_REGISTRY },
] as const;

describe("CODE_REGISTRY cross-chain color sync", () => {
  for (const { name, registry } of SIBLING_REGISTRIES) {
    for (const sibEntry of registry) {
      const psyEntry = PSY_REGISTRY.find(e => e.family === sibEntry.family);
      if (!psyEntry) continue;

      it(`${name} · "${sibEntry.family}" · color matches PsyChain`, () => {
        expect(psyEntry.color).toBe(sibEntry.color);
      });
    }
  }

  it("PsyChain has entries for FAM-CIED, FAM-CGM, and FAM-BCI", () => {
    const families = PSY_REGISTRY.map(e => e.family);
    expect(families.some(f => f.startsWith("FAM-CIED"))).toBe(true);
    expect(families.some(f => f.startsWith("FAM-CGM"))).toBe(true);
    expect(families.some(f => f.startsWith("FAM-BCI"))).toBe(true);
  });
});
