import { describe, expect, it, vi } from "vitest";
import { resolveHostedClerkConfig } from "./hosted-clerk-config";

const base = { local: false, key: "synthetic-instance-key", development: false };
describe("explicit hosted Clerk transport", () => {
  it("preserves managed transport by default", () => {
    const derive = vi.fn(() => "synthetic-managed-key");
    expect(resolveHostedClerkConfig({ ...base, proxyUrl: "/api/__clerk" }, derive))
      .toEqual({ publishableKey: "synthetic-managed-key", proxyUrl: "/api/__clerk", error: null });
    expect(derive).toHaveBeenCalledExactlyOnceWith(base.key);
  });
  it("preserves managed development's suppression of the production proxy", () => {
    expect(resolveHostedClerkConfig({ ...base, development: true, proxyUrl: "/api/__clerk" }, () => "fixture"))
      .toEqual({ publishableKey: "fixture", proxyUrl: undefined, error: null });
  });
  it.each([true, false])("uses the configured instance directly without host derivation: development=%s", development => {
    const derive = vi.fn(() => { throw Error("must not derive"); });
    expect(resolveHostedClerkConfig({ ...base, development, transport: "direct" }, derive))
      .toEqual({ publishableKey: base.key, error: null });
    expect(derive).not.toHaveBeenCalled();
  });
  it.each([true, false])("rejects direct/proxy conflicts even in development=%s", development => {
    const derive = vi.fn();
    const config = resolveHostedClerkConfig({
      ...base, development, transport: "direct", proxyUrl: "/api/__clerk",
    }, derive);
    expect(config.error).toMatch(/cannot use a configured Clerk proxy/);
    expect(config.publishableKey).toBeUndefined();
    expect(config.proxyUrl).toBeUndefined();
    expect(derive).not.toHaveBeenCalled();
  });
  it.each(["unexpected", "DIRECT"])("fails closed for an unknown transport: %s", transport => {
    const derive = vi.fn();
    expect(resolveHostedClerkConfig({ ...base, transport }, derive).error).toMatch(/Invalid/);
    expect(derive).not.toHaveBeenCalled();
  });
  it.each(["", " ", undefined])("rejects missing hosted configuration without deriving anything: %s", key => {
    const derive = vi.fn();
    const config = resolveHostedClerkConfig({ ...base, key, transport: "direct" }, derive);
    expect(config.error).toMatch(/missing/);
    expect(config.publishableKey).toBeUndefined();
    expect(derive).not.toHaveBeenCalled();
  });
  it("does not select hosted authority or evaluate the SDK helper in local mode", () => {
    const derive = vi.fn();
    expect(resolveHostedClerkConfig({
      ...base, local: true, transport: "unexpected", proxyUrl: "/api/__clerk",
    }, derive)).toEqual({ error: null });
    expect(derive).not.toHaveBeenCalled();
  });
  it("reports managed resolution failure without leaking exception details", () => {
    const config = resolveHostedClerkConfig(base, () => { throw Error("private details"); });
    expect(config).toEqual({ error: "Managed hosted authentication configuration could not be resolved." });
  });
});
