import { describe, expect, it } from "vitest";
import { GP_PLATFORMS } from "../Products";

describe("Products Pi and WL visibility entries", () => {
  it("links the actual workspace surfaces without promising an install or hardware attestation", () => {
    const fleet = GP_PLATFORMS.find((product) => product.id === "gp-pi-fleet-cyber-visibility");
    const wl = GP_PLATFORMS.find((product) => product.id === "sovereign-wl-composer");
    expect(fleet?.href).toBe("/sovereign-wl-composer/pi-fleet");
    expect(fleet?.desc).toMatch(/Cloud receipts do not discover nearby LAN devices, prove physical hardware/);
    expect(wl?.href).toBe("/sovereign-wl-composer/security");
    expect(wl?.desc).toMatch(/does not purchase licenses, deploy agents, certify hardware/);
  });
});