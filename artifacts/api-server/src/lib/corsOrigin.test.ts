import { describe, expect, it } from "vitest";
import { isAllowedCorsOrigin } from "./corsOrigin";

describe("isAllowedCorsOrigin", () => {
  it.each([
    ["localhost", "http://localhost", true],
    ["localhost with valid port", "https://localhost:3000", true],
    ["IPv4 loopback", "http://127.0.0.1", true],
    ["IPv4 loopback with port", "http://127.0.0.1:5173", true],
    ["IPv6 loopback", "http://[::1]:8080", true],
    ["configured production apex", "https://gpcybersecurity.com", true],
    ["verified Jacob HTTPS origin", "https://gpjacob.com", true],
    ["configured production www host", "https://www.gpcybersecurity.com", true],
    ["configured production http origin", "http://kojie.works", true],
    ["Replit dev preview", "https://my-app.replit.dev", true],
    ["nested Replit dev preview", "https://preview.my-app.replit.dev", true],
    ["Replit app preview", "https://my-app.replit.app", true],
    ["configured Authentiaad preview", "https://authentiaad-demo.replit.app", true],
  ])("allows %s", (_label, origin, expected) => {
    expect(isAllowedCorsOrigin(origin)).toBe(expected);
  });

  it.each([
    ["loopback attacker suffix", "http://localhost.attacker.example"],
    ["loopback embedded in hostname", "http://notlocalhost.example"],
    ["IPv4 loopback attacker suffix", "http://127.0.0.1.attacker.example"],
    ["unconfigured production suffix", "https://gpcybersecurity.com.attacker.example"],
    ["unconfigured production prefix", "https://notgpcybersecurity.com"],
    ["Jacob attacker suffix", "https://gpjacob.com.attacker.example"],
    ["Jacob attacker prefix", "https://notgpjacob.com"],
    ["unconfigured Jacob sibling", "https://www.gpjacob.com"],
    ["unconfigured Jacob subdomain", "https://other.gpjacob.com"],
    ["unconfigured Jacob HTTP origin", "http://gpjacob.com"],
    ["unconfigured Jacob port", "https://gpjacob.com:8443"],
    ["Replit attacker suffix", "https://app.replit.dev.attacker.example"],
    ["credentials", "https://user:pass@localhost"],
    ["path", "https://localhost/private"],
    ["query", "https://localhost?x=1"],
    ["fragment", "https://localhost#fragment"],
    ["arbitrary scheme", "javascript://localhost"],
    ["invalid port text", "http://localhost:abc"],
    ["out-of-range port", "http://localhost:65536"],
    ["leading-zero port spelling", "http://localhost:08080"],
    ["explicit default port", "http://localhost:80"],
    ["noncanonical IPv4 spelling", "http://127.1"],
    ["noncanonical hostname case", "https://LOCALHOST"],
    ["trailing slash origin spelling", "https://localhost/"],
    ["malformed hostname label", "https://bad..replit.dev"],
  ])("rejects %s", (_label, origin) => {
    expect(isAllowedCorsOrigin(origin)).toBe(false);
  });
});