import "@testing-library/jest-dom/vitest";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import AiTaskScheduler from "../AiTaskScheduler";
afterEach(() => cleanup());

describe("AiTaskScheduler UI accessibility and structure", () => {
  it("renders with 44px min-height controls", async () => {
    render(<AiTaskScheduler />);
    
    // Check for the "Submit Task" button
    const submitBtn = await screen.findByRole("button", { name: /\+ Submit Task/i });
    expect(submitBtn.className).toContain("min-h-[44px]");

    // Check refresh button
    const refreshBtn = await screen.findByRole("button", { name: /Refresh tasks/i });
    expect(refreshBtn).toBeInTheDocument();
    expect(refreshBtn.className).toContain("min-h-[44px]");
  });
});
