import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ProjectEnclave from "../project/enclave";

vi.mock("wouter", () => ({
  useRoute: () => [true, { id: "1" }],
}));

describe("ProjectEnclave UI accessibility and structure", () => {
  it("renders with properly labeled refresh button", async () => {
    render(<ProjectEnclave />);
    const refreshBtn = await screen.findByRole("button", { name: /Refresh status/i });
    expect(refreshBtn).toBeInTheDocument();
    expect(refreshBtn.className).toContain("min-h-[44px]");
  });
});
