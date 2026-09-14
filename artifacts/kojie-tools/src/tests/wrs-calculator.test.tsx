import { afterEach, describe, test, expect, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import WrsCalculator from "../pages/WrsCalculator";

describe("WRS Multi-Isotope Component", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  test("loads MARSSIM generic screening DCGL_W from ontology for catalog isotopes", () => {
    render(<WrsCalculator />);
    
    const optionC14 = screen.getAllByText(/Carbon-14 \(C-14\) \(DCGL: 5000\)/i)[0];
    expect(optionC14).toBeInTheDocument();
    
    const dcglInput = screen.getAllByPlaceholderText(/Approved site-specific DCGL_W/i)[0];
    expect(dcglInput).toBeDisabled();
    expect(dcglInput).toHaveValue(5000);
  });

  test("allows site-specific override for DCGL_W", () => {
    render(<WrsCalculator />);
    
    const dcglInput = screen.getAllByPlaceholderText(/Approved site-specific DCGL_W/i)[0];
    const overrideCheck = screen.getAllByRole("checkbox")[0];
    
    expect(dcglInput).toBeDisabled();
    
    fireEvent.click(overrideCheck);
    
    expect(dcglInput).not.toBeDisabled();
    
    fireEvent.change(dcglInput, { target: { value: "6000" } });
    expect(dcglInput).toHaveValue(6000);
  });

  test("calculates fraction math and mixture sum accurately", () => {
    const { container } = render(<WrsCalculator />);
    
    // Default fraction is 3900 / 5000 = 0.7800
    expect(container.textContent).toContain("0.7800");
    
    const addBtn = screen.getAllByText("+ Add Isotope")[0];
    fireEvent.click(addBtn);
    
    const selects = screen.getAllByRole("combobox");
    const lastSelect = selects[selects.length - 1];
    
    fireEvent.change(lastSelect, { target: { value: "Co-60" } });
    expect(lastSelect).toHaveValue("Co-60");
    expect(screen.getByText("WRS REVIEW REQUIRED")).toBeInTheDocument();
    expect(screen.getByText(/INCOMPLETE · 0\.7800 entered/i)).toBeInTheDocument();
  });

  test("preserves a measured zero instead of treating it as missing", () => {
    render(<WrsCalculator />);

    fireEvent.change(screen.getByPlaceholderText(/e.g. 150 \(for mixture sum\)/i), {
      target: { value: "0" },
    });

    expect(screen.getAllByText("0.0000").length).toBeGreaterThan(0);
    expect(screen.queryByText(/INCOMPLETE ·/i)).not.toBeInTheDocument();
  });

  test("does not present a statistical pass as approval-ready without the site basis and mixture controls", () => {
    render(<WrsCalculator />);

    expect(screen.getByText("Additional approval review controls remain open")).toBeInTheDocument();

    const basisLabel = screen.getByText("Approved site basis confirmed.").closest("label");
    const basisCheckbox = basisLabel?.querySelector("input");
    expect(basisCheckbox).toBeTruthy();
    fireEvent.click(basisCheckbox!);
    fireEvent.change(screen.getByPlaceholderText(/e.g. 150 \(for mixture sum\)/i), {
      target: { value: "6000" },
    });

    expect(screen.getByText("Additional approval review controls remain open")).toBeInTheDocument();
    expect(screen.getAllByText("1.2000").length).toBeGreaterThan(0);
  });

  test("invalidates site-basis confirmation whenever the radionuclide or effective DCGL changes", () => {
    render(<WrsCalculator />);

    const basisCheckbox = screen.getByText("Approved site basis confirmed.").closest("label")!.querySelector("input")!;
    const isotopeSelect = screen.getAllByRole("combobox")[0];
    const overrideCheckbox = screen.getAllByRole("checkbox")[0];
    const dcglInput = screen.getAllByPlaceholderText(/Approved site-specific DCGL_W/i)[0];

    fireEvent.click(basisCheckbox);
    expect(basisCheckbox).toBeChecked();
    fireEvent.change(isotopeSelect, { target: { value: "Co-60" } });
    expect(basisCheckbox).not.toBeChecked();

    fireEvent.click(basisCheckbox);
    fireEvent.click(overrideCheckbox);
    expect(basisCheckbox).not.toBeChecked();

    fireEvent.click(basisCheckbox);
    fireEvent.change(dcglInput, { target: { value: "8000" } });
    expect(basisCheckbox).not.toBeChecked();

    fireEvent.change(isotopeSelect, { target: { value: "custom" } });
    const customName = screen.getByPlaceholderText("e.g. Se-79");
    fireEvent.change(customName, { target: { value: "Se-79" } });
    fireEvent.click(basisCheckbox);
    fireEvent.change(customName, { target: { value: "Se-79 revised" } });
    expect(basisCheckbox).not.toBeChecked();
  });

  test("flags duplicate catalog radionuclides instead of silently double-counting them", () => {
    render(<WrsCalculator />);
    fireEvent.click(screen.getByText("+ Add Isotope"));

    expect(screen.getByText(/Duplicate catalog radionuclides: C-14/i)).toBeInTheDocument();
  });

  test("provides customizable organization name and report title in metadata", () => {
    render(<WrsCalculator />);
    
    const metaBtn = screen.getAllByText(/Report Header Info/i)[0];
    fireEvent.click(metaBtn);
    
    const orgInput = screen.getByPlaceholderText(/e.g. Acme Corp/i);
    const titleInput = screen.getByPlaceholderText(/Custom header title/i);
    
    expect(orgInput).toBeInTheDocument();
    expect(titleInput).toBeInTheDocument();
    
    fireEvent.change(orgInput, { target: { value: "Test Organization" } });
    fireEvent.change(titleInput, { target: { value: "My Test Report" } });
    
    expect(orgInput).toHaveValue("Test Organization");
    expect(titleInput).toHaveValue("My Test Report");
  });

  test("writes the isotope evidence, regulatory basis, and escaped approval title to the report", () => {
    const write = vi.fn();
    vi.spyOn(window, "open").mockReturnValue({
      document: { write, close: vi.fn() },
    } as unknown as Window);
    render(<WrsCalculator />);

    fireEvent.click(screen.getByText(/Report Header Info/i));
    fireEvent.change(screen.getByPlaceholderText(/e.g. Acme Corp/i), {
      target: { value: "Plant <North>" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Custom header title/i), {
      target: { value: "Final <Approval> Record" },
    });
    fireEvent.change(screen.getByPlaceholderText("YYYY-MM-DD"), {
      target: { value: "2026-09-13<img src=x onerror=alert(1)>" },
    });
    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: "custom" } });
    fireEvent.change(screen.getByPlaceholderText("e.g. Se-79"), {
      target: { value: "Se-79<img src=x onerror=alert(2)>" },
    });
    fireEvent.change(screen.getAllByPlaceholderText(/Approved site-specific DCGL_W/i)[0], {
      target: { value: "5000" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Generate Professional Report/i }));

    const html = String(write.mock.calls[0]?.[0] ?? "");
    expect(html).toContain("Final &lt;Approval&gt; Record");
    expect(html).toContain("Plant &lt;North&gt;");
    expect(html).toContain("Se-79&lt;img src=x onerror=alert(2)&gt;");
    expect(html).toContain("2026-09-13&lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img src=x onerror=alert");
    expect(html).toContain("Site Override");
    expect(html).toContain("approval not confirmed");
    expect(html).toContain("Ontology Revision:");
    expect(html).toContain("approved site FSS/LTP");
    expect(html).toContain("Raw Ref:");
    expect(html).toContain("Adj Ref:");
    expect(html).toContain("Mixture-screen boundary:");
  });
});
