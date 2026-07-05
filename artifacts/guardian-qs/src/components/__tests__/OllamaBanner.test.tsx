/**
 * Unit tests for the OllamaBanner platform-detection branching and
 * dismiss-state transitions.
 *
 * The banner shows a different restart command depending on whether the
 * user is on Windows (PowerShell) or macOS/Linux (bash). These tests
 * pin that branching so a future refactor can't silently break it for
 * half the user base.
 *
 * Three complementary layers:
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
 *  3. Dismiss-state tests: verify that the banner hides when dismissed=true
 *     and that clicking the dismiss button invokes the dismiss callback.
 *     Guards against future changes to useOllamaHealth or the conditional
 *     rendering logic silently breaking the session-suppress behaviour.
 *
 * vitest config sets restoreMocks: true, so vi.spyOn stubs are torn down
 * automatically after each test. RTL cleanup() removes rendered trees.
 */

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { getOllamaRestartCommand, OllamaBanner } from "../OllamaBanner";
import * as aiConfig from "@/lib/aiConfig";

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

/**
 * Override navigator.userAgentData.platform — the modern path that
 * isWindows() prefers over the legacy navigator.platform getter.
 *
 * jsdom does not implement userAgentData at all, so we define the
 * property directly. The afterEach() below deletes it so the property
 * is absent again (mirroring a non-Chromium browser) for the next test.
 */
function mockUserAgentData(platform: string) {
  Object.defineProperty(navigator, "userAgentData", {
    configurable: true,
    writable: true,
    value: { platform },
  });
}

function clearUserAgentData() {
  Object.defineProperty(navigator, "userAgentData", {
    configurable: true,
    writable: true,
    value: undefined,
  });
}

// ---------------------------------------------------------------------------
// Mock useOllamaHealth — vi.fn() lets individual tests override the return
// value via mockReturnValue() without re-hoisting the whole mock.
// ---------------------------------------------------------------------------

vi.mock("@/lib/aiConfig", () => ({
  useOllamaHealth: vi.fn(() => ({
    isLocalMode: true,
    reachable: false,
    dismissed: false,
    dismiss: vi.fn(),
  })),
  useIsLocalAiMode: vi.fn(() => false),
  useAiLoadingMessage: vi.fn(() => ({ isLocalAiMode: false, loadingMessage: "" })),
  useEscalatingAiLoadingMessage: vi.fn(() => ({
    isLocalAiMode: false,
    loadingMessage: "",
  })),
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
// Layer 1b: pure-function tests via navigator.userAgentData.platform
//
// Modern Chromium-based browsers expose navigator.userAgentData.platform
// instead of (or in addition to) navigator.platform. isWindows() prefers
// userAgentData when present, so these tests exercise that fast path
// independently of the legacy fallback.
// ---------------------------------------------------------------------------

describe("getOllamaRestartCommand – userAgentData.platform path", () => {
  afterEach(() => {
    clearUserAgentData();
  });

  it("returns the PowerShell command when userAgentData.platform is 'Windows'", () => {
    mockUserAgentData("Windows");
    const cmd = getOllamaRestartCommand();
    expect(cmd).toBe(POWERSHELL_CMD);
    expect(cmd).toContain("powershell");
  });

  it("returns the PowerShell command when userAgentData.platform is 'Windows' regardless of navigator.platform", () => {
    mockUserAgentData("Windows");
    mockPlatform("MacIntel");
    const cmd = getOllamaRestartCommand();
    expect(cmd).toBe(POWERSHELL_CMD);
  });

  it("returns the bash command when userAgentData.platform is 'macOS'", () => {
    mockUserAgentData("macOS");
    const cmd = getOllamaRestartCommand();
    expect(cmd).toBe(BASH_CMD);
    expect(cmd).not.toContain("powershell");
  });

  it("returns the bash command when userAgentData.platform is 'Linux'", () => {
    mockUserAgentData("Linux");
    const cmd = getOllamaRestartCommand();
    expect(cmd).toBe(BASH_CMD);
    expect(cmd).not.toContain("powershell");
  });

  it("returns the bash command when userAgentData.platform is 'iOS'", () => {
    mockUserAgentData("iOS");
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

// ---------------------------------------------------------------------------
// Layer 2b: render-level tests via navigator.userAgentData.platform
//
// Mirrors Layer 2 but exercises the Chromium userAgentData path so a
// regression there would be caught even in a render context.
// ---------------------------------------------------------------------------

describe("OllamaBanner – rendered <code> block command (userAgentData path)", () => {
  afterEach(() => {
    cleanup();
    clearUserAgentData();
  });

  it("shows the PowerShell command in the code block when userAgentData.platform is 'Windows'", () => {
    mockUserAgentData("Windows");
    const { getByTestId } = render(<OllamaBanner />);
    const banner = getByTestId("ollama-unreachable-banner");
    const codeEl = banner.querySelector("code");
    expect(codeEl).not.toBeNull();
    expect(codeEl!.textContent).toBe(POWERSHELL_CMD);
    expect(codeEl!.textContent).toContain("powershell");
  });

  it("shows the bash command in the code block when userAgentData.platform is 'macOS'", () => {
    mockUserAgentData("macOS");
    const { getByTestId } = render(<OllamaBanner />);
    const banner = getByTestId("ollama-unreachable-banner");
    const codeEl = banner.querySelector("code");
    expect(codeEl).not.toBeNull();
    expect(codeEl!.textContent).toBe(BASH_CMD);
    expect(codeEl!.textContent).not.toContain("powershell");
  });

  it("shows the bash command in the code block when userAgentData.platform is 'Linux'", () => {
    mockUserAgentData("Linux");
    const { getByTestId } = render(<OllamaBanner />);
    const banner = getByTestId("ollama-unreachable-banner");
    const codeEl = banner.querySelector("code");
    expect(codeEl).not.toBeNull();
    expect(codeEl!.textContent).toBe(BASH_CMD);
  });
});

// ---------------------------------------------------------------------------
// Layer 3: dismiss-state tests — session-suppress behaviour
//
// These tests use vi.mocked() to override useOllamaHealth's return value
// per-test, covering the three key state transitions the component cares
// about:
//   a) dismissed=false  → banner is rendered
//   b) dismissed=true   → banner is NOT rendered (null return)
//   c) button click     → dismiss callback is invoked
// ---------------------------------------------------------------------------

describe("OllamaBanner – dismiss-state transitions", () => {
  afterEach(() => {
    cleanup();
    vi.mocked(aiConfig.useOllamaHealth).mockReset();
  });

  it("renders the banner when dismissed is false (not yet dismissed)", () => {
    vi.mocked(aiConfig.useOllamaHealth).mockReturnValue({
      isLocalMode: true,
      reachable: false,
      dismissed: false,
      dismiss: vi.fn(),
    });

    render(<OllamaBanner />);

    // getByTestId throws if the element is absent — finding it proves presence.
    const banner = screen.getByTestId("ollama-unreachable-banner");
    expect(banner).toBeTruthy();
  });

  it("does NOT render the banner when dismissed is true (session-suppressed)", () => {
    vi.mocked(aiConfig.useOllamaHealth).mockReturnValue({
      isLocalMode: true,
      reachable: false,
      dismissed: true,
      dismiss: vi.fn(),
    });

    render(<OllamaBanner />);

    // queryByTestId returns null when the element is absent.
    expect(screen.queryByTestId("ollama-unreachable-banner")).toBeNull();
  });

  it("calls the dismiss callback exactly once when the dismiss button is clicked", () => {
    const dismiss = vi.fn();
    vi.mocked(aiConfig.useOllamaHealth).mockReturnValue({
      isLocalMode: true,
      reachable: false,
      dismissed: false,
      dismiss,
    });

    render(<OllamaBanner />);

    const btn = screen.getByTestId("ollama-banner-dismiss");
    fireEvent.click(btn);

    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// Layer 1c: pure-function tests — Firefox / Safari fallback paths
//
// Firefox and Safari do not expose navigator.userAgentData at all.
// The isWindows() implementation uses:
//   userAgentData?.platform ?? navigator.platform
//
// That means two distinct "no userAgentData" shapes must fall back to
// navigator.platform:
//   a) userAgentData = { platform: undefined }  — partial object, platform
//      key present but value is undefined (partial Chromium-lite shim)
//   b) userAgentData = null / omitted entirely  — typical Firefox/Safari
//
// These cases were not covered by the earlier blocks, which only set a
// non-undefined userAgentData.platform string.
// ---------------------------------------------------------------------------

/**
 * Sets navigator.userAgentData to an object whose .platform is undefined.
 * This mimics a partial shim (or a future browser that exposes the object
 * but leaves platform unpopulated) and forces the ?? fallback.
 */
function mockPartialUserAgentData() {
  Object.defineProperty(navigator, "userAgentData", {
    configurable: true,
    writable: true,
    value: { platform: undefined },
  });
}

/**
 * Sets navigator.userAgentData to null, mirroring a browser that actively
 * sets the property to null rather than leaving it absent.
 */
function mockNullUserAgentData() {
  Object.defineProperty(navigator, "userAgentData", {
    configurable: true,
    writable: true,
    value: null,
  });
}

describe("getOllamaRestartCommand – Firefox/Safari fallback (no userAgentData.platform)", () => {
  afterEach(() => {
    clearUserAgentData();
  });

  // ── partial object: userAgentData = { platform: undefined } ──────────────

  it("falls back to navigator.platform (Win32) when userAgentData.platform is undefined", () => {
    mockPartialUserAgentData();
    mockPlatform("Win32");
    expect(getOllamaRestartCommand()).toBe(POWERSHELL_CMD);
  });

  it("falls back to navigator.platform (Win64) when userAgentData.platform is undefined", () => {
    mockPartialUserAgentData();
    mockPlatform("Win64");
    expect(getOllamaRestartCommand()).toBe(POWERSHELL_CMD);
  });

  it("falls back to navigator.platform (MacIntel) when userAgentData.platform is undefined", () => {
    mockPartialUserAgentData();
    mockPlatform("MacIntel");
    expect(getOllamaRestartCommand()).toBe(BASH_CMD);
  });

  it("falls back to navigator.platform (Linux x86_64) when userAgentData.platform is undefined", () => {
    mockPartialUserAgentData();
    mockPlatform("Linux x86_64");
    expect(getOllamaRestartCommand()).toBe(BASH_CMD);
  });

  // ── null userAgentData ────────────────────────────────────────────────────

  it("falls back to navigator.platform (Win32) when userAgentData is null", () => {
    mockNullUserAgentData();
    mockPlatform("Win32");
    expect(getOllamaRestartCommand()).toBe(POWERSHELL_CMD);
  });

  it("falls back to navigator.platform (MacIntel) when userAgentData is null", () => {
    mockNullUserAgentData();
    mockPlatform("MacIntel");
    expect(getOllamaRestartCommand()).toBe(BASH_CMD);
  });

  it("falls back to navigator.platform (Linux x86_64) when userAgentData is null", () => {
    mockNullUserAgentData();
    mockPlatform("Linux x86_64");
    expect(getOllamaRestartCommand()).toBe(BASH_CMD);
  });

  // ── absent userAgentData (jsdom default — true Firefox/Safari shape) ──────

  it("uses navigator.platform (Win32) when userAgentData is absent entirely", () => {
    // clearUserAgentData() sets it to undefined, which is the jsdom default
    // (no userAgentData property). We clear it explicitly here to be certain.
    clearUserAgentData();
    mockPlatform("Win32");
    expect(getOllamaRestartCommand()).toBe(POWERSHELL_CMD);
  });

  it("uses navigator.platform (MacIntel) when userAgentData is absent entirely", () => {
    clearUserAgentData();
    mockPlatform("MacIntel");
    expect(getOllamaRestartCommand()).toBe(BASH_CMD);
  });
});

// ---------------------------------------------------------------------------
// Layer 2c: render-level tests — Firefox / Safari fallback paths
//
// Mirrors Layer 1c at the render level so a regression in how the component
// wires the command into the <code> element is also caught.
// ---------------------------------------------------------------------------

describe("OllamaBanner – rendered <code> block (Firefox/Safari fallback)", () => {
  afterEach(() => {
    cleanup();
    clearUserAgentData();
  });

  it("shows the PowerShell command when userAgentData.platform is undefined and platform is Win32", () => {
    mockPartialUserAgentData();
    mockPlatform("Win32");
    const { getByTestId } = render(<OllamaBanner />);
    const codeEl = getByTestId("ollama-unreachable-banner").querySelector("code");
    expect(codeEl).not.toBeNull();
    expect(codeEl!.textContent).toBe(POWERSHELL_CMD);
  });

  it("shows the bash command when userAgentData.platform is undefined and platform is MacIntel", () => {
    mockPartialUserAgentData();
    mockPlatform("MacIntel");
    const { getByTestId } = render(<OllamaBanner />);
    const codeEl = getByTestId("ollama-unreachable-banner").querySelector("code");
    expect(codeEl).not.toBeNull();
    expect(codeEl!.textContent).toBe(BASH_CMD);
  });

  it("shows the PowerShell command when userAgentData is null and platform is Win32", () => {
    mockNullUserAgentData();
    mockPlatform("Win32");
    const { getByTestId } = render(<OllamaBanner />);
    const codeEl = getByTestId("ollama-unreachable-banner").querySelector("code");
    expect(codeEl).not.toBeNull();
    expect(codeEl!.textContent).toBe(POWERSHELL_CMD);
  });

  it("shows the bash command when userAgentData is null and platform is MacIntel", () => {
    mockNullUserAgentData();
    mockPlatform("MacIntel");
    const { getByTestId } = render(<OllamaBanner />);
    const codeEl = getByTestId("ollama-unreachable-banner").querySelector("code");
    expect(codeEl).not.toBeNull();
    expect(codeEl!.textContent).toBe(BASH_CMD);
  });

  it("shows the PowerShell command when userAgentData is absent and platform is Win32", () => {
    clearUserAgentData();
    mockPlatform("Win32");
    const { getByTestId } = render(<OllamaBanner />);
    const codeEl = getByTestId("ollama-unreachable-banner").querySelector("code");
    expect(codeEl).not.toBeNull();
    expect(codeEl!.textContent).toBe(POWERSHELL_CMD);
  });

  it("shows the bash command when userAgentData is absent and platform is Linux x86_64", () => {
    clearUserAgentData();
    mockPlatform("Linux x86_64");
    const { getByTestId } = render(<OllamaBanner />);
    const codeEl = getByTestId("ollama-unreachable-banner").querySelector("code");
    expect(codeEl).not.toBeNull();
    expect(codeEl!.textContent).toBe(BASH_CMD);
  });
});
