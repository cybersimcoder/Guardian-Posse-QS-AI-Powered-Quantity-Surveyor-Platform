import "@testing-library/jest-dom/vitest";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import ProjectCalendar from "../calendar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
afterEach(() => cleanup());

describe("ProjectCalendar UI accessibility and structure", () => {
  const queryClient = new QueryClient();

  it("renders calendar controls with accessible names", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ProjectCalendar />
      </QueryClientProvider>
    );
    expect(screen.getByRole("button", { name: /Previous month/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Next month/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Add Event/i })).toBeInTheDocument();
  });

  it("renders the 44px min-height buttons in calendar header", () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ProjectCalendar />
      </QueryClientProvider>
    );
    const addEventButton = screen.getByRole("button", { name: /Add Event/i });
    expect(addEventButton.className).toContain("min-h-[44px]");
  });
});
