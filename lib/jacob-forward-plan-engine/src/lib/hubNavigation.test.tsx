import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { HubToolLink, guardianDestination, QS_ORIGIN_KEY } from "@workspace/brand-tokens/hub-navigation";

afterEach(() => { cleanup(); vi.unstubAllEnvs(); localStorage.clear(); });

it.each(["/sovereign-pi-demo", "/pentest-pi", "/pi-enclave"])("uses plain hosted document navigation for %s", path => {
  expect(guardianDestination(path)).toBe(path);
  render(<HubToolLink href={path}>Open tool</HubToolLink>);
  expect(screen.getByRole("link").getAttribute("href")).toBe(path);
});

it("preserves an explicitly selected native QS origin and overridden listener/base path", () => {
  expect(guardianDestination("/pentest-pi", { native: true, origin: "https://my-hub.local:55173/" }))
    .toBe("https://my-hub.local:55173/pentest-pi");
  expect(guardianDestination("/sovereign-pi-demo", { native: true, hostname: "hub.local", port: "55173", base: "/hub/" }))
    .toBe("http://hub.local:55173/hub/sovereign-pi-demo");
});

it.each(["https://user:pass@host/", "javascript:alert(1)", "https://host/path", "https://host/?key=1"])("rejects unsafe native origin %s", origin => {
  expect(guardianDestination("/pentest-pi", { native: true, origin })).toBeUndefined();
});

it("does not guess the current sibling port and enables both Pi links after address selection", () => {
  vi.stubEnv("VITE_LOCAL_HUB_API_PORT", "8080");
  vi.stubEnv("VITE_GP_GUARDIAN_PORT", "");
  render(<><HubToolLink href="/pentest-pi">Pi 2</HubToolLink><HubToolLink href="/sovereign-pi-demo">Pi 1</HubToolLink></>);
  expect(screen.queryByRole("link")).toBeNull();
  const input = screen.getAllByLabelText("QS Hub address")[0];
  fireEvent.change(input, { target: { value: "http://hub.local:55173/" } });
  fireEvent.submit(input.closest("form")!);
  expect(localStorage.getItem(QS_ORIGIN_KEY)).toBe("http://hub.local:55173");
  expect(screen.getByRole("link", { name: "Pi 2" }).getAttribute("href")).toBe("http://hub.local:55173/pentest-pi");
  expect(screen.getByRole("link", { name: "Pi 1" }).getAttribute("href")).toBe("http://hub.local:55173/sovereign-pi-demo");
});

it("uses launcher-provided native port, never the API port", () => {
  vi.stubEnv("VITE_GP_AUTH_MODE", "local");
  vi.stubEnv("BASE_URL", "/forward-plan-engine/");
  vi.stubEnv("VITE_GP_GUARDIAN_PORT", "55173");
  render(<HubToolLink href="/pentest-pi">Pi 2</HubToolLink>);
  expect(screen.getByRole("link").getAttribute("href")).toContain(":55173/pentest-pi");
});
