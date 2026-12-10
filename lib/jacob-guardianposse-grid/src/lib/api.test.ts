import { describe, expect, it } from "vitest";
import { resolveApiBase } from "./api";

describe("API origin resolution", () => {
  it("targets the configured local Hub API port on the browser's current hostname", () => {
    expect(resolveApiBase("8080", true, "/guardianposse-grid/", "hub.local"))
      .toBe("http://hub.local:8080/api/");
    expect(resolveApiBase("8091", true, "/guardianposse-grid/", "192.168.1.40"))
      .toBe("http://192.168.1.40:8091/api/");
  });

  it("uses the registered API path in production and preview outside local Hub mode", () => {
    expect(resolveApiBase(undefined, true, "/guardianposse-grid/", "hub.local")).toBe("/api/");
    expect(resolveApiBase(undefined, false, "/guardianposse-grid/", "preview.local"))
      .toBe("/api/");
  });
});