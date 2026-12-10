import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import Nav from "./Nav";
import { CATEGORY_META } from "@/data/categoryMeta";
import { NAV_TRIGGER_IDLE } from "@workspace/brand-tokens/nav-theme";

afterEach(cleanup);
it.each(["/", "/regulations-library"])("leaves Hub-owned categories out of desktop and mobile top tabs at %s", (path) => {
  const { hook } = memoryLocation({ path });
  render(<Router hook={hook}><Nav /></Router>);
  expect(screen.getByRole("navigation").classList.contains("gp-navigation")).toBe(true);
  expect(screen.queryByText("LASER & PHOTONICS")).toBeNull();
  expect(screen.queryByText("CYBERSECURITY")).toBeNull();
  expect(CATEGORY_META.some(c => c.key === "laser" || c.key === "cybersecurity")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
  expect(screen.queryByText("LASER & PHOTONICS")).toBeNull();
  expect(screen.queryByText("CYBERSECURITY")).toBeNull();
   const nuclearTriggers = screen.getAllByRole("button", { name: /^NUCLEAR$/ });
  expect(nuclearTriggers).toHaveLength(2);
  for (const trigger of nuclearTriggers) expect(trigger.className).toContain(NAV_TRIGGER_IDLE);
});
