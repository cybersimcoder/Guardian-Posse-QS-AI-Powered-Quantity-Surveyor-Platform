import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { GridFooter } from "./GridFooter";
import { IPNotice } from "./IPNotice";

afterEach(cleanup);

describe("Grid footer and contact rendering", () => {
  it("keeps company, veteran-owned business, copyright and the primary public identity", () => {
    render(<GridFooter />);
    const footer = screen.getByRole("contentinfo");
    expect(within(footer).queryByText(/Our Domains/i)).toBeNull();
    expect(within(footer).getByRole("link", { name: "guardianposse.com" }).getAttribute("href")).toBe("https://guardianposse.com");
    expect(within(footer).getByRole("link", { name: "Grid home" })).toBeTruthy();
    expect(within(footer).getByRole("link", { name: "Contact" }).getAttribute("href")).toContain("/contact");
    expect(footer.querySelector(".border-border\\/30")).toBeNull();
    expect(footer.textContent).toContain("SDVOSB");
    expect(footer.textContent).toContain("Service-Disabled Veteran-Owned Small Business");
    expect(footer.textContent).toContain(`© ${new Date().getFullYear()} Guardian Posse, LLC. All rights reserved.`);
    expect(footer.textContent).toContain("Guardian Posse");
    expect(readFileSync("src/App.tsx", "utf8")).toContain("<GridFooter />");
  });

  it("publishes the replacement NDA contact label and mail destination", () => {
    render(<IPNotice />);
    expect(screen.getByRole("link", { name: "kojie@guardianposse.com" }).getAttribute("href"))
      .toBe("mailto:kojie@guardianposse.com");
  });
});
