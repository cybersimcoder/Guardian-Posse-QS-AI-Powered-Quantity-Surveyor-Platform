import { describe, expect, it } from "vitest";
import { publicCybersecurityPolicy } from "./publicCybersecurityPolicy.js";

describe("public cybersecurity response-policy mapping", () => {
  it.each([
    [401, "CYBER-OBS-AUTH-1", "Authentication required"],
    [403, "CYBER-OBS-ACCESS-1", "Access request forbidden"],
    [429, "CYBER-OBS-RATE-1", "Request rate limited"],
    [400, "CYBER-OBS-REQUEST-1", "Request not fulfilled"],
    [404, "CYBER-OBS-REQUEST-1", "Request not fulfilled"],
    [422, "CYBER-OBS-REQUEST-1", "Request not fulfilled"],
    [500, "CYBER-OBS-AVAIL-1", "Service error recorded"],
    [503, "CYBER-OBS-AVAIL-1", "Service error recorded"],
    [200, "CYBER-OBS-RESPONSE-1", "API response completed"],
    [204, "CYBER-OBS-RESPONSE-1", "API response completed"],
    [302, "CYBER-OBS-REDIRECT-1", "HTTP 3xx response recorded"],
    [304, "CYBER-OBS-REDIRECT-1", "HTTP 3xx response recorded"],
  ])("maps HTTP %s to its declared observation policy", (status, id, label) => {
    const event = publicCybersecurityPolicy(Number(status));
    expect(event.policy).toContain(id);
    expect(event.label).toBe(label);
    expect(event.decision).toBe(`HTTP ${status}`);
    expect(event.receipt).toContain("unsigned");
    expect(event.assurance).toContain("enforcing policy identifier is not supplied");
  });
  it.each([0, 199, 600, 401.5, Number.NaN, Number.POSITIVE_INFINITY])("rejects unsupported status %s", status => {
    expect(() => publicCybersecurityPolicy(status)).toThrow();
  });
});
