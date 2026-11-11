import "@testing-library/jest-dom/vitest";
import fs from "node:fs";
import path from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Router } from "wouter";
import FormalEvidence, { SOURCE_SESSIONS } from "./FormalEvidence";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("shows local source definitions, never remote proof progress or a completed kernel result", () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  render(<Router base="/guardianposse-grid"><FormalEvidence /></Router>);
  expect(screen.getByRole("heading", { name: "Formal evidence" })).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Kernel verification unavailable");
  expect(screen.getAllByText("Source declaration only · kernel result not loaded")).toHaveLength(4);
  expect(screen.getByRole("link", { name: "Open local receipt ledger" }))
    .toHaveAttribute("href", "/guardianposse-grid/receipts");
  expect(fetch).not.toHaveBeenCalled();
  expect(document.querySelector('a[href^="http"]')).toBeNull();
});

it("keeps the catalogue aligned with actual QS session declarations and source directories", () => {
  const root = path.resolve("../..");
  const source = fs.readFileSync(path.join(root, "formal/ROOT"), "utf8");
  for (const session of SOURCE_SESSIONS) {
    expect(source).toMatch(new RegExp(`^session ${session.name}(?:\\s|$)`, "m"));
    expect(fs.statSync(path.join(root, session.source)).isDirectory()).toBe(true);
  }
});
