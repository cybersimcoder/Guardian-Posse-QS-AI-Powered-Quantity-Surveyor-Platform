import { CMMC_L2_REV2_CANONICAL_IDENTIFIERS } from "./cmmcL2SourceCustody.js";

/** Collection references only. Never promotes a link to assessment acceptance. */
export function collectedCmmcControls(links: ReadonlyArray<{ controlId: string; state: string }>): number {
  const controls = links.filter(link => link.state !== "rejected")
    .map(link => link.controlId.trim().replace(/^CMMC:/i, "").replace(/^[A-Z]{2}\.L[12]-/i, ""))
    .filter(id => CMMC_L2_REV2_CANONICAL_IDENTIFIERS.has(id));
  return new Set(controls).size;
}
