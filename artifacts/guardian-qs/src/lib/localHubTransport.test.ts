import { describe, expect, it } from "vitest";
import { localHubRequestCredentials } from "./localHubTransport";

const preview = "https://guardian-qs--cnvs-test.picard.replit.dev";

describe("local Hub sandbox transport boundary", () => {
  it.each([
    "/api/platform/setup-status",
    "/api-server/api/platform/me",
    `${preview}/api/platform/login`,
  ])("allows opted-in same-origin sandbox transport: %s", (url) => {
    expect(localHubRequestCredentials(url, `${preview}/local-account`, "true")).toBe("same-origin");
  });

  it.each([undefined, "", "false", "TRUE", "1"])("requires an explicit opt-in: %s", (flag) => {
    expect(localHubRequestCredentials("/api/platform/me", preview, flag)).toBe("omit");
  });

  it.each([
    "https://guardianposse.com/",
    "https://other.replit.dev/",
    "http://guardian-qs--cnvs-test.picard.replit.dev/",
    "https://guardian-qs--cnvs-test.picard.replit.dev.evil.invalid/",
    "https://picard.replit.dev/",
    "http://localhost:5180/",
    "https://localhost/",
    "http://127.0.0.1:8080/",
    "http://[::1]:8080/",
    "http://192.168.1.10/",
    "file:///Applications/Guardian/index.html",
    "not-a-url",
  ])("keeps non-sandbox browser locations cookieless: %s", (page) => {
    expect(localHubRequestCredentials("/api/platform/me", page, "true")).toBe("omit");
  });

  it.each([
    "https://qs-api--cnvs-test.picard.replit.dev/api/platform/me",
    "http://guardian-qs--cnvs-test.picard.replit.dev/api/platform/me",
    "https://guardian-qs--cnvs-test.picard.replit.dev:8443/api/platform/me",
    "//evil.invalid/api/platform/me",
    "https://user:password@guardian-qs--cnvs-test.picard.replit.dev/api/platform/me",
    "http://[",
    "data:text/plain,hello",
  ])("never broadens credentials to other origins or unsafe URLs: %s", (url) => {
    expect(localHubRequestCredentials(url, preview, "true")).toBe("omit");
  });
});
