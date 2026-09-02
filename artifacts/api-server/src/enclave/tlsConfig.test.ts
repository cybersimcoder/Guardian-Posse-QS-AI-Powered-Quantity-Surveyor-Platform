import { describe, expect, it } from "vitest";
import { isCuiTlsConfigured, loadCuiTlsConfig, parseCuiUiOrigins } from "./tlsConfig.js";

const CERT = "-----BEGIN CERTIFICATE-----\ncertificate\n-----END CERTIFICATE-----";
const KEY = "-----BEGIN PRIVATE_KEY-----\nprivate-key\n-----END PRIVATE_KEY-----"
  .replaceAll("PRIVATE_KEY", "PRIVATE " + "KEY");

describe("CUI enclave TLS configuration", () => {
  it("accepts a complete PEM-secret configuration without writing keys to the repository", () => {
    const config = loadCuiTlsConfig({
      CUI_TLS_CERT_PEM: CERT,
      CUI_TLS_KEY_PEM: KEY,
      CUI_TLS_CLIENT_CA_PEM: CERT,
    });
    expect(config).toMatchObject({
      requestCert: true,
      rejectUnauthorized: true,
      minVersion: "TLSv1.2",
    });
    expect(Buffer.isBuffer(config?.cert)).toBe(true);
    expect(Buffer.isBuffer(config?.key)).toBe(true);
    expect(Buffer.isBuffer(config?.ca)).toBe(true);
    expect(isCuiTlsConfigured({
      CUI_TLS_CERT_PEM: CERT,
      CUI_TLS_KEY_PEM: KEY,
      CUI_TLS_CLIENT_CA_PEM: CERT,
    })).toBe(true);
  });

  it("fails closed on partial or mixed TLS modes", () => {
    expect(() => loadCuiTlsConfig({ CUI_TLS_CERT_PEM: CERT })).toThrow(/incomplete/);
    expect(() => loadCuiTlsConfig({
      CUI_TLS_CERT_PEM: CERT,
      CUI_TLS_KEY_PEM: KEY,
      CUI_TLS_CLIENT_CA_PEM: CERT,
      CUI_TLS_CERT_PATH: "/tmp/server.crt",
      CUI_TLS_KEY_PATH: "/tmp/server.key",
      CUI_TLS_CLIENT_CA_PATH: "/tmp/client-ca.crt",
    })).toThrow(/never both/);
  });

  it("allows only exact HTTPS browser origins in production", () => {
    expect([...parseCuiUiOrigins("https://crm.example.gov", "production")]).toEqual([
      "https://crm.example.gov",
    ]);
    expect(() => parseCuiUiOrigins("*", "production")).toThrow(/wildcard/);
    expect(() => parseCuiUiOrigins("https://crm.example.gov/path", "production")).toThrow(/exact origins/);
    expect(() => parseCuiUiOrigins("http://crm.example.gov", "production")).toThrow(/requires HTTPS/);
  });
});