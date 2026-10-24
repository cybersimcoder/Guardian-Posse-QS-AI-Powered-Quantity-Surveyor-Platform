import { describe, expect, it } from "vitest";
import { normalizeQsHubOrigin, PI_BRIDGE_LINKS, resolvePiBridgeHref } from "./piOperationsLinks";

describe("Pi bridge destination boundaries", () => {
  const qs = PI_BRIDGE_LINKS.find(link => link.id === "qs-telemetry")!;
  const grid = PI_BRIDGE_LINKS.find(link => link.id === "grid-fleet")!;

  it("uses artifact prefixes for Grid and root paths for hosted QS", () => {
    expect(resolvePiBridgeHref(grid, "/guardianposse-grid/")).toBe("/guardianposse-grid/pi-fleet");
    expect(resolvePiBridgeHref(qs, "/guardianposse-grid/")).toBe("/pi-telemetry");
  });
  it("uses the operator-selected local host and port, not Grid's origin or a guessed port", () => {
    expect(resolvePiBridgeHref(qs, "/guardianposse-grid/", {
      enabled: true, qsOrigin: "http://192.168.4.20:55173/",
    })).toBe("http://192.168.4.20:55173/pi-telemetry");
  });
  it("leaves local QS destinations unavailable until their origin is configured", () => {
    expect(resolvePiBridgeHref(qs, "/", { enabled: true, qsOrigin: "" })).toBeUndefined();
    expect(resolvePiBridgeHref(grid, "/", { enabled: true, qsOrigin: "" })).toBe("/pi-fleet");
  });
  it.each(["javascript:alert(1)", "file:///tmp/hub", "https://user:password@hub.example",
    "http://hub.example/path", "http://hub.example/?token=x", "http://hub.example/#x", "not a URL"])(
    "rejects unsafe or non-origin addresses: %s", value => {
      expect(normalizeQsHubOrigin(value)).toBeNull();
    },
  );
  it("preserves HTTPS and configured ports", () => {
    expect(normalizeQsHubOrigin(" https://hub.example:8443/ ")).toBe("https://hub.example:8443");
  });
});
