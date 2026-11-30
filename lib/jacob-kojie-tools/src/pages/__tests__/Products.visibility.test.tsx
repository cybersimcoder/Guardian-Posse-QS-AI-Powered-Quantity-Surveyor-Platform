import { describe, expect, it } from "vitest";
import { GP_PLATFORMS, GP_SERVICES, GP_TECH_PRODUCTS } from "../Products";

describe("Products Pi and WL visibility entries", () => {
  it("separates operational NC2 file jobs from independently gated Codebook evaluation", () => {
    for (const id of ["nucleus-encoder", "nucleus-decoder"]) {
      const p = GP_TECH_PRODUCTS.find(p => p.id === id)!;
      expect(p.href).toBe("/nucleus");
      expect(p.status).toBe("enterprise");
      expect(p.badge).toContain("TARGET GATED");
      expect(p.desc).not.toMatch(/post-quantum compression|hardware level|CRTA per frame/i);
    }
    const cb = GP_TECH_PRODUCTS.find(p => p.id === "nucleus-codebook")!;
    expect(cb.status).toBe("enterprise");
    expect(cb.href).toBe("/sovereign-wl-composer/nucleus-verigate");
    expect(cb.desc).toMatch(/Independent acceptance attestation/);
    expect(cb.badge).toContain("EVALUATION");
  });
  it("prominently lists Composer with scoped, separately governed capabilities", () => {
    const fleet = GP_PLATFORMS.find((product) => product.id === "gp-pi-fleet-cyber-visibility");
    const wl = GP_PLATFORMS.find((product) => product.id === "sovereign-wl-composer");
    expect(fleet?.href).toBe("/sovereign-wl-composer/pi-fleet");
    expect(fleet?.desc).toMatch(/Cloud receipts do not discover nearby LAN devices, prove physical hardware/);
    expect(GP_PLATFORMS.findIndex((product) => product.id === "sovereign-wl-composer")).toBe(1);
    expect(wl?.href).toBe("/sovereign-wl-composer");
    expect(wl?.desc).toMatch(/branded workspace.*reported Pi and security posture.*customers retain governance of their users and keys/i);
    expect(wl?.desc).toMatch(/Governed compression is available as a separately licensed capability, not enabled by default/i);
    expect(wl?.desc).toMatch(/key alone does not grant full product access/i);
    expect(wl?.desc).toMatch(/does not verify live enforcement/i);

    const program = GP_SERVICES.find((service) => service.id === "white-label-program");
    expect(program?.href).toBe("/sovereign-wl-composer");
    expect(program?.desc).toMatch(/products separately included in the agreement/i);
    expect(program?.desc).toMatch(/Governed compression may be licensed separately and is not automatically enabled/i);
    expect(program?.desc).not.toMatch(/entire Guardian Posse stack|full stack/i);
    expect(program?.desc).toMatch(/key alone does not grant full product access/i);
  });
});