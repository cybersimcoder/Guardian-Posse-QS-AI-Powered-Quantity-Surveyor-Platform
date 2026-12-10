import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import Products, { PRODUCTS } from "../Products";

afterEach(cleanup);

describe("catalogue runtime qualification boundaries", () => {
  it("discovers operational NC2 file jobs without reclassifying every execution target as production accepted", () => {
    for (const id of ["nucleus-encoder", "nucleus-decoder"]) {
      const p = PRODUCTS.find(p => p.id === id)!;
      expect(p.group).toBe("enterprise");
      expect(p.ctaHref).toBe("/nucleus");
      expect(p.badge).toBe("OPERATIONAL · TARGET GATED");
      expect(p.readiness?.productionGate).toMatch(/release signature/);
      expect(p.readiness?.productionGate).toMatch(/installed.target/);
      expect(p.tagline).not.toMatch(/Post-Quantum Compression/);
    }
    expect(PRODUCTS.find(p => p.id === "nucleus-codebook")!.ctaHref).toBe("/sovereign-wl-composer/nucleus-verigate");
  });
  it("lists the implemented Codebook builder without claiming automatic sealing or production acceptance", () => {
    const codebook = PRODUCTS.find(p => p.id === "nucleus-codebook")!;
    expect(codebook.group).toBe("enterprise");
    expect(codebook.version).toBe("Verified Codebook v2");
    expect(codebook.readiness?.state).toBe("Operational evaluation");
    expect(codebook.specs.some(s => s.value.includes("run build:codebook"))).toBe(true);
    expect(codebook.bullets.join(" ")).not.toMatch(/NCLA-CR seals/);
    expect(codebook.readiness?.productionGate).toMatch(/No automatic activation or promotion/);
  });

  it("keeps NC2 baseline, Codebook lifecycle and VeriGate kit acceptance separate", () => {
    const pcm4 = PRODUCTS.find(p => p.id === "pcm4-nucleus-edge")!;
    const verigate = PRODUCTS.find(p => p.id === "verigate")!;
    expect(pcm4.readiness?.state).toBe("Production baseline");
    expect(pcm4.readiness?.productionGate).toMatch(/serialized PostgreSQL transactions/);
    expect(pcm4.readiness?.productionGate).toMatch(/installed target acceptance and independent reviews remain separate/);
    expect(verigate.readiness?.state).toBe("Operational evaluation");
    expect(verigate.readiness?.operational).toMatch(/mocked.*not a live delivery claim/);
    expect(verigate.readiness?.productionGate).toMatch(/does not provide production API\/auth/);
  });

  it("renders the selected runtime's production gates and updates them on selection", async () => {
    render(<Products />);
    expect(screen.getByTestId("catalogue-nucleus-offer").getAttribute("href")).toBe("/nucleus");
    fireEvent.click(screen.getByTestId("button-view-all"));
    fireEvent.click(screen.getByText("Nucleus Codebook SDK"));
    let readiness = await screen.findByRole("region", { name: "Deployment readiness" });
    expect(within(readiness).getByText(/Deployment readiness: Operational evaluation/)).toBeTruthy();
    expect(within(readiness).getByText(/No automatic activation or promotion/)).toBeTruthy();
    fireEvent.click(screen.getByText("PCM4 Nucleus Edge"));
    await waitFor(() => expect(screen.getByText(/Deployment readiness: Production baseline/)).toBeTruthy());
    readiness = screen.getByRole("region", { name: "Deployment readiness" });
    expect(within(readiness).getByText(/serialized PostgreSQL transactions/)).toBeTruthy();
  });
});
