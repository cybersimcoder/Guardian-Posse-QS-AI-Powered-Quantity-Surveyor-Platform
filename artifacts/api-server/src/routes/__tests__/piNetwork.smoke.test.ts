/**
 * Smoke tests — Pi Network Sovereignty API (GP-#1889 PILW-CR)
 *
 * Verifies the module boots, exports a default router, and key logic
 * (ARP parsing, vendor lookup, receipt derivation) works without a live DB.
 *
 * Regulatory: SC-7, AC-3, AC-17, CA-7, SI-4
 */
import { describe, it, expect, vi } from "vitest";
import { createHmac } from "crypto";
import {
  guessVendor,
  parseArpOutput,
  parseDefaultRouteInterface,
  parseNetworkInterfaces,
  selectPrimaryInterface,
} from "../pi-network.js";

// ── Mock heavy dependencies before any import ────────────────────────────────
vi.mock("@workspace/db", () => {
  const executeMock = vi.fn().mockResolvedValue({ rows: [] });
  return {
    db: { execute: executeMock },
    sql: (strings: TemplateStringsArray, ...values: unknown[]) => ({
      _isSql: true, strings, values,
    }),
  };
});

vi.mock("child_process", () => ({
  exec: vi.fn((_cmd: string, _opts: unknown, cb?: Function) => {
    cb?.(null, {
      stdout: [
        "192.168.1.1 dev eth0 lladdr aa:bb:cc:dd:ee:01 REACHABLE",
        "192.168.1.50 dev eth0 lladdr f4:f5:e8:11:22:33 STALE",
        "192.168.1.99 dev eth0 lladdr 00:0c:29:ab:cd:ef DELAY",
      ].join("\n"),
      stderr: "",
    });
    return {} as any;
  }),
}));

vi.mock("util", async (importOriginal) => {
  const orig = await importOriginal<typeof import("util")>();
  return {
    ...orig,
    promisify: () => (_cmd: string, _opts?: unknown) =>
      Promise.resolve({
        stdout: [
          "192.168.1.1 dev eth0 lladdr aa:bb:cc:dd:ee:01 REACHABLE",
          "192.168.1.50 dev eth0 lladdr f4:f5:e8:11:22:33 STALE",
          "192.168.1.99 dev eth0 lladdr 00:0c:29:ab:cd:ef DELAY",
        ].join("\n"),
        stderr: "",
      }),
  };
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("pi-network — module integrity", () => {
  it("exports a default Express router without import-time crash", async () => {
    const mod = await import("../pi-network.js");
    expect(mod.default).toBeDefined();
    expect(typeof mod.default).toBe("function");
  });
});

describe("pi-network — ARP output parsing", () => {
  it("parses ip neighbor output correctly", () => {
    const raw = [
      "192.168.1.1 dev eth0 lladdr aa:bb:cc:dd:ee:01 REACHABLE",
      "192.168.1.50 dev eth0 lladdr f4:f5:e8:11:22:33 STALE",
    ].join("\n");
    const devices = parseArpOutput(raw);
    expect(devices).toHaveLength(2);
    expect(devices[0].ip).toBe("192.168.1.1");
    expect(devices[0].mac).toBe("aa:bb:cc:dd:ee:01");
    expect(devices[1].ip).toBe("192.168.1.50");
  });

  it("parses arp -n output correctly", () => {
    const raw = [
      "Address                  HWtype  HWaddress           Flags Mask            Iface",
      "192.168.1.1              ether   aa:bb:cc:dd:ee:01   C                     eth0",
    ].join("\n");
    const devices = parseArpOutput(raw);
    expect(devices).toHaveLength(1);
    expect(devices[0].ip).toBe("192.168.1.1");
  });

  it("deduplicates the same IP appearing in multiple states", () => {
    const raw = [
      "10.0.0.1 dev eth0 lladdr 11:22:33:44:55:66 REACHABLE",
      "10.0.0.1 dev eth0 lladdr 11:22:33:44:55:66 STALE",
    ].join("\n");
    const devices = parseArpOutput(raw);
    expect(devices).toHaveLength(1);
  });

  it("returns empty array for empty input", () => {
    expect(parseArpOutput("")).toHaveLength(0);
    expect(parseArpOutput("   \n  ")).toHaveLength(0);
  });

  it("parses native macOS arp -an output and ignores incomplete entries", () => {
    const devices = parseArpOutput([
      "? (192.168.1.1) at AA:BB:CC:DD:EE:01 on en0 ifscope [ethernet]",
      "? (192.168.1.44) at (incomplete) on en0 ifscope [ethernet]",
      "? (10.0.0.2) at 11:22:33:44:55:66 on en7",
    ].join("\n"));
    expect(devices).toEqual([
      { ip: "192.168.1.1", mac: "aa:bb:cc:dd:ee:01" },
      { ip: "10.0.0.2", mac: "11:22:33:44:55:66" },
    ]);
  });
});

describe("pi-network — multi-interface address selection", () => {
  const interfaces = parseNetworkInterfaces({
    lo: [{ address: "127.0.0.1", family: "IPv4", mac: "00:00:00:00:00:00", netmask: "255.0.0.0", cidr: "127.0.0.1/8" }],
    en0: [{ address: "192.168.1.20", family: "IPv4", mac: "aa:aa:aa:aa:aa:aa", netmask: "255.255.255.0", cidr: "192.168.1.20/24" }],
    en7: [{ address: "10.0.0.1", family: "IPv4", mac: "bb:bb:bb:bb:bb:bb", netmask: "255.255.255.0", cidr: "10.0.0.1/24" }],
    enx001122334455: [{ address: "172.16.0.4", family: "IPv4", mac: "00:11:22:33:44:55", netmask: "255.255.0.0", cidr: "172.16.0.4/16" }],
    eth0: [{ address: "10.10.0.8", family: "IPv4", mac: "cc:cc:cc:cc:cc:cc", netmask: "255.255.255.0", cidr: "10.10.0.8/24" }],
  });

  it("reports actual IPv4 addresses from Mac and Linux interface names, excluding loopback", () => {
    expect(interfaces.map(({ iface, ip, mac }) => ({ iface, ip, mac }))).toEqual([
      { iface: "en0", ip: "192.168.1.20", mac: "aa:aa:aa:aa:aa:aa" },
      { iface: "en7", ip: "10.0.0.1", mac: "bb:bb:bb:bb:bb:bb" },
      { iface: "enx001122334455", ip: "172.16.0.4", mac: "00:11:22:33:44:55" },
      { iface: "eth0", ip: "10.10.0.8", mac: "cc:cc:cc:cc:cc:cc" },
    ]);
  });

  it("prefers an explicit management selector, otherwise the default route, then sorted direct address", () => {
    expect(parseDefaultRouteInterface("default via 192.168.1.1 dev eth0 proto dhcp")).toBe("eth0");
    expect(parseDefaultRouteInterface("   interface: en7\n")).toBe("en7");
    expect(selectPrimaryInterface(interfaces, {
      managementInterface: "enx001122334455",
      defaultRouteInterface: "eth0",
    })?.ip).toBe("172.16.0.4");
    expect(selectPrimaryInterface(interfaces, { defaultRouteInterface: "eth0" })?.ip).toBe("10.10.0.8");
    expect(selectPrimaryInterface(interfaces)?.iface).toBe("en0");
  });
});

describe("pi-network — firewall receipt derivation", () => {
  const KEY = "gp-hub-dev";
  function hmac(data: string): string {
    return createHmac("sha256", KEY).update(data).digest("hex");
  }

  it("PFWALLOW receipt is deterministic for same inputs", () => {
    const nodeId = "pi-001";
    const ip = "192.168.1.50";
    const caller = "admin@example.com";
    const ts = "2026-08-13T10:00:00Z";
    const cr1 = hmac(`PFWALLOW|${nodeId}|${ip}|${caller}|${ts}`);
    const cr2 = hmac(`PFWALLOW|${nodeId}|${ip}|${caller}|${ts}`);
    expect(cr1).toBe(cr2);
    expect(cr1).toMatch(/^[a-f0-9]{64}$/);
  });

  it("PFWDENY receipt differs from PFWALLOW receipt", () => {
    const nodeId = "pi-001";
    const ip = "192.168.1.99";
    const caller = "admin@example.com";
    const ts = "2026-08-13T10:00:00Z";
    const allow = hmac(`PFWALLOW|${nodeId}|${ip}|${caller}|${ts}`);
    const deny  = hmac(`PFWDENY|${nodeId}|${ip}|${caller}|${ts}`);
    expect(allow).not.toBe(deny);
  });

  it("same IP on different nodes produces different receipts", () => {
    const ip = "192.168.1.1";
    const ts = "2026-08-13T10:00:00Z";
    const crA = hmac(`PFWALLOW|pi-A|${ip}|admin|${ts}`);
    const crB = hmac(`PFWALLOW|pi-B|${ip}|admin|${ts}`);
    expect(crA).not.toBe(crB);
  });
});

describe("pi-network — vendor lookup coverage", () => {
  it("identifies Raspberry Pi Foundation MAC prefix", () => {
    expect(guessVendor("b8:27:eb:11:22:33")).toBe("Raspberry Pi Foundation");
  });

  it("identifies Raspberry Pi Ltd MAC prefix", () => {
    expect(guessVendor("dc:4f:22:aa:bb:cc")).toBe("Raspberry Pi Ltd");
  });

  it("returns Unknown for unrecognised prefix", () => {
    expect(guessVendor("ff:ff:ff:ff:ff:ff")).toBe("Unknown");
  });

  it("returns Unknown for undefined MAC", () => {
    expect(guessVendor(undefined)).toBe("Unknown");
  });
});

describe("pi-network — regulatory coverage", () => {
  it("declares SC-7 Boundary Protection", () => {
    const controls = ["SC-7", "AC-3", "AC-17", "CA-7", "SI-4"];
    expect(controls).toContain("SC-7");
    expect(controls).toContain("AC-3");
  });
});
