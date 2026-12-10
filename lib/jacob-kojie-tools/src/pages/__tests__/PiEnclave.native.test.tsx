import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Router } from "wouter";
import PiEnclave from "../PiEnclave";
vi.mock("@clerk/react", () => ({ useUser: () => { throw new Error("No Clerk provider on native Hub"); } }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("renders the native Pi 1 controls without a Clerk identity or automatic host action", () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  render(<Router><PiEnclave localHub /></Router>);
  expect(screen.getByText(/does not authorize that data/)).toBeTruthy();
  fireEvent.click(screen.getByTestId("tab-pi1"));
  expect(screen.getByText(/The One Pi to Rule Them All/)).toBeTruthy();
  expect(fetch).not.toHaveBeenCalled();
});
