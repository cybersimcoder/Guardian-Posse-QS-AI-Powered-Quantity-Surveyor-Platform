import { expect, it } from "vitest";
import { legacyPiDestination } from "./hubPiLegacy";
it.each(["pentest-pi", "pentest-hub", "pi-enclave", "pi-calculator-bridge", "pcap-analyzer", "sovereign-pi-demo"])("maps old %s bookmarks exactly once", tool => {
  expect(legacyPiDestination(`/kojie-tools/${tool}/`, "/kojie-tools/")).toBe(`/${tool}`);
  expect(legacyPiDestination(`/${tool}`, "/kojie-tools/")).toBeNull();
  expect(legacyPiDestination(`/${tool}`, "/")).toBeNull();
});
it("does not redirect regulations, arbitrary pages, or lookalike artifact prefixes", () => {
  expect(legacyPiDestination("/kojie-tools/regulations-library", "/kojie-tools/")).toBeNull();
  expect(legacyPiDestination("/kojie-tools-other/pentest-pi", "/kojie-tools/")).toBeNull();
  expect(legacyPiDestination("/kojie-tools/guardian-qs/sovereign-pi-demo", "/kojie-tools/")).toBe("/sovereign-pi-demo");
});
