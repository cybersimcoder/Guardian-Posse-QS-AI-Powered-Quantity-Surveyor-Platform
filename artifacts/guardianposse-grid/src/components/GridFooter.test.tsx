import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { GridFooter } from "./GridFooter";
import { IPNotice } from "./IPNotice";

afterEach(cleanup);

describe("Grid footer and contact rendering", () => {
  it("keeps company, veteran-owned business and current copyright without domain links or an empty separator", () => {
    render(<GridFooter />);
    const footer = screen.getByRole("contentinfo");
    expect(within(footer).queryByText(/Our Domains/i)).toBeNull();
    expect(within(footer).queryAllByRole("link")).toHaveLength(0);
    expect(footer.querySelector(".border-border\\/30")).toBeNull();
    expect(footer.textContent).toContain("SDVOSB");
    expect(footer.textContent).toContain("Service-Disabled Veteran-Owned Small Business");
    expect(footer.textContent).toContain(`© ${new Date().getFullYear()} Guardian Posse, LLC. All rights reserved.`);
    for (const product of ["AI Governer", "VeriGate", "Nucleus"]) expect(footer.textContent).toContain(product);
    expect(readFileSync("src/App.tsx", "utf8")).toContain("<GridFooter />");
  });

  it("publishes the replacement NDA contact label and mail destination", () => {
    render(<IPNotice />);
    expect(screen.getByRole("link", { name: "kojie@guardianposse.com" }).getAttribute("href"))
      .toBe("mailto:kojie@guardianposse.com");
  });
});
