/**
 * Unit tests for the OllamaBanner platform-detection branching.
 *
 * The banner shows a different restart command depending on whether the
 * user is on Windows (PowerShell) or macOS/Linux (bash). These tests
 * pin that branching so a future refactor can't silently break it for
 * half the user base.
 *
 * Two complementary layers:
 *
 *  1. Pure-function tests (no React): stub navigator.platform, call the
 *     exported getOllamaRestartCommand() helper, assert the right string.
 *
 *  2. Render-level tests: mock useOllamaHealth so the banner is visible,
 *     stub navigator.platform, render <OllamaBanner>, and assert the
 *     <code> element text contains the expected command. Guards against
 *     the component ever bypassing the helper or wiring a different value
 *     into the code block.
 *
 * vitest config sets restoreMocks: true, so vi.spyOn stubs are torn down
 * automatically after each test. RTL cleanup() removes rendered trees.
 */

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { getOllamaRestartCommand, OllamaBanner } from "../OllamaBanner";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const POWERSHELL_CMD =
  "powershell -ExecutionPolicy Bypass -File scripts\\offline\\start-windows.ps1";
const BASH_CMD = "bash scripts/offline/start.sh";

/**
 * Spy on navigator.platform so we can simulate different OS values.
 * jsdom exposes platform as a configurable getter; vitest's
 * restoreMocks: true will reset it automatically after each test.
 */
function mockPlatform(value: string) {
  vi.spyOn(navigator, "platform", "get").mockReturnValue(value);
}

// ---------------------------------------------------------------------------
// Mock useOllamaHealth so the banner is always visible in render tests.
// ---------------------------------------------------------------------------

vi.mock("@/lib/aiConfig", () => ({
  useOllamaHealth: () => ({
    isLocalMode: true,
    reachable: false,
    dismissed: false,
    dismiss: vi.fn(),
  }),
  useIsLocalAiMode: () => false,
  useAiLoadingMessage: () => ({ isLocalAiMode: false, loadingMessage: "" }),
  useEscalatingAiLoadingMessage: () => ({
    isLocalAiMode: false,
    loadingMessage: "",
  }),
}));

// ---------------------------------------------------------------------------
// Layer 1: pure-function tests (fast, no React renderer)
// ---------------------------------------------------------------------------

describe("getOllamaRestartCommand – platform-specific string selection", () => {
  it("returns the PowerShell command when navigator.platform is Win32", () => {
    mockPlatform("Win32");
    const cmd = getOllamaRestartCommand();
    expect(cmd).toBe(POWERSHELL_CMD);
    expect(cmd).toContain("powershell");
  });

  it("returns the PowerShell command when navigator.platform is Win64", () => {
    mockPlatform("Win64");
    expect(getOllamaRestartCommand()).toBe(POWERSHELL_CMD);
  });

  it("returns the bash command when navigator.platform is MacIntel", () => {
    mockPlatform("MacIntel");
    const cmd = getOllamaRestartCommand();
    expect(cmd).toBe(BASH_CMD);
    expect(cmd).not.toContain("powershell");
  });

  it("returns the bash command when navigator.platform is Linux x86_64", () => {
    mockPlatform("Linux x86_64");
    const cmd = getOllamaRestartCommand();
    expect(cmd).toBe(BASH_CMD);
    expect(cmd).not.toContain("powershell");
  });

  it("returns the bash command when navigator.platform is iPhone", () => {
    mockPlatform("iPhone");
    expect(getOllamaRestartCommand()).toBe(BASH_CMD);
  });
});

// ---------------------------------------------------------------------------
// Layer 2: render-level tests — assert the <code> block in the DOM.
// Each test renders into a fresh container; cleanup() tears it down.
// ---------------------------------------------------------------------------

describe("OllamaBanner – rendered <code> block command", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows the PowerShell command in the code block on Windows (Win32)", () => {
    mockPlatform("Win32");
    const { getByTestId } = render(<OllamaBanner />);
    const banner = getByTestId("ollama-unreachable-banner");
    const codeEl = banner.querySelector("code");
    expect(codeEl).not.toBeNull();
    expect(codeEl!.textContent).toBe(POWERSHELL_CMD);
    expect(codeEl!.textContent).toContain("powershell");
  });

  it("shows the bash command in the code block on macOS (MacIntel)", () => {
    mockPlatform("MacIntel");
    const { getByTestId } = render(<OllamaBanner />);
    const banner = getByTestId("ollama-unreachable-banner");
    const codeEl = banner.querySelector("code");
    expect(codeEl).not.toBeNull();
    expect(codeEl!.textContent).toBe(BASH_CMD);
    expect(codeEl!.textContent).not.toContain("powershell");
  });

  it("shows the bash command in the code block on Linux (Linux x86_64)", () => {
    mockPlatform("Linux x86_64");
    const { getByTestId } = render(<OllamaBanner />);
    const banner = getByTestId("ollama-unreachable-banner");
    const codeEl = banner.querySelector("code");
    expect(codeEl).not.toBeNull();
    expect(codeEl!.textContent).toBe(BASH_CMD);
  });
});
