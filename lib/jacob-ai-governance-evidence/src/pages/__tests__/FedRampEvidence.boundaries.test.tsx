import { describe, expect, it } from "vitest";
import { FW } from "../FedRampEvidence";

describe("FedRAMP deployment evidence boundaries", () => {
  const controls = FW.families.flatMap(family => family.controls);
  it("does not mark unverified boundary, transit or at-rest protection as met", () => {
    for (const id of ["SC-7", "SC-8", "SC-28"]) {
      expect(controls.find(control => control.id === id)?.status).toBe("PARTIAL");
    }
  });
  it("never equates Nucleus compression with encryption or a universal savings rate", () => {
    const control = controls.find(control => control.id === "SC-28");
    expect(control?.mechanism).toContain("not encryption");
    expect(control?.mechanism).not.toMatch(/82%|cryptographic lock/i);
  });
  it("keeps application verification distinct from packet-level enforcement", () => {
    expect(controls.find(control => control.id === "SC-7")?.mechanism).toContain("not a network firewall");
  });
});
