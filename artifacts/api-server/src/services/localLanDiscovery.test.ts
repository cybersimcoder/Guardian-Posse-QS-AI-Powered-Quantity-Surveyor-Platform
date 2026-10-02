import { describe, expect, it, vi } from "vitest";
import net from "node:net";
import { discoverLocalLan, parseLanNeighbors, probeLocalService, validateLocalProbe } from "./localLanDiscovery.js";

const interfaces = [
  { name: "en5", address: "10.0.0.1", netmask: "255.255.255.0" },
  { name: "en0", address: "192.168.1.20", netmask: "255.255.255.0" },
];
describe("local LAN observations versus registration", () => {
  it("keeps all hardware unverified and normalizes macOS short MAC octets", () => {
    const rows = parseLanNeighbors([
      "? (10.0.0.2) at ac:de:48:0:1:2 on en5 ifscope [ethernet]",
      "gp-pi-one.local (10.0.0.3) at b8:27:eb:1:2:3 on en5 ifscope [ethernet]",
      "? (10.0.0.3) at b8:27:eb:01:02:03 on en5 ifscope [ethernet]",
      "? (10.0.0.4) at (incomplete) on en5 ifscope [ethernet]",
      "? (224.0.0.1) at 01:00:5e:00:00:01 on en5",
      "? (999.0.0.1) at aa:bb:cc:dd:ee:ff on en5",
      "? (10.0.0.8) at ff:ff:ff:ff:ff:ff on en5",
      "? (10.0.0.9) at 00:00:00:00:00:00 on en5",
    ].join("\n"));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ ip: "10.0.0.2", mac: "ac:de:48:00:01:02", identity: "unverified", reachability: "unknown" });
    expect(rows[1]).toMatchObject({ hardwareHint: "possible_raspberry_pi", identity: "unverified" });
    expect(rows[1]).not.toHaveProperty("ownerId");
    expect(rows[1]).not.toHaveProperty("role");
  });

  it("refuses cloud discovery before running any native command", async () => {
    let called = false;
    await expect(discoverLocalLan({ platform: "linux", interfaces, readArp: async () => { called = true; return ""; } }))
      .rejects.toThrow("MAC_HUB_REQUIRED");
    expect(called).toBe(false);
  });

  it("reports cache observations without probes, registration or unrelated interfaces", async () => {
    const result = await discoverLocalLan({
      platform: "darwin", interfaces,
      readArp: async () => "? (10.0.0.2) at ac:de:48:01:02:03 on en5\n? (172.16.1.2) at ac:de:48:01:02:04 on obsolete0",
    });
    expect(result.neighbors).toHaveLength(1);
    expect(result.source).toBe("macos_neighbor_cache");
    expect(result.registration).toBe("not_performed");
    expect(result.interfaces).toEqual(interfaces);
  });

  it("permits quiet same-subnet targets but binds the selected Ethernet source, not Wi-Fi", () => {
    expect(validateLocalProbe("10.0.0.4", "en5", 8080, interfaces)).toEqual({
      ip: "10.0.0.4", port: 8080, interface: "en5", localAddress: "10.0.0.1",
    });
    expect(() => validateLocalProbe("10.0.0.4", "en0", 8080, interfaces)).toThrow();
  });

  it.each([
    ["10.0.0.0", "en5", 8080], ["10.0.0.255", "en5", 8080],
    ["127.0.0.1", "en5", 8080], ["224.0.0.1", "en5", 8080],
    ["10.0.0.2", "unknown", 8080], ["10.0.0.2", "en5", 4444],
    ["10.0.0.2", "en5", "8080"], ["10.0.0.2;whoami", "en5", 22],
    ["https://10.0.0.2", "en5", 443], ["10.10.10.2", "en5", 22],
  ])("rejects an out-of-scope target or port: %s / %s / %s", (ip, name, port) => {
    expect(() => validateLocalProbe(ip, name, port, interfaces)).toThrow();
  });

  it("does not connect on cloud or malformed scope and never promotes a connection to identity", async () => {
    const connected: unknown[] = [];
    const connect = async (target: unknown) => { connected.push(target); return "tcp_connected"; };
    await expect(probeLocalService("10.0.0.2", "en5", 8080, { platform: "linux", interfaces, connect })).rejects.toThrow();
    await expect(probeLocalService("192.168.1.1", "en5", 8080, { platform: "darwin", interfaces, connect })).rejects.toThrow();
    expect(connected).toHaveLength(0);
    const result = await probeLocalService("10.0.0.2", "en5", 8090, { platform: "darwin", interfaces, connect });
    expect(connected).toHaveLength(1);
    expect(result).toMatchObject({ result: "tcp_connected", identity: "unverified", registration: "not_performed" });
  });

  it("serializes connections and releases the admission slot after failure", async () => {
    let release!: (result: string) => void;
    const pending = probeLocalService("10.0.0.2", "en5", 8080, {
      platform: "darwin", interfaces, connect: () => new Promise(resolve => { release = resolve; }),
    });
    await expect(probeLocalService("10.0.0.3", "en5", 8080, { platform: "darwin", interfaces })).rejects.toThrow("LOCAL_PROBE_BUSY");
    release("timeout"); await pending;
    await expect(probeLocalService("10.0.0.2", "en5", 8080, {
      platform: "darwin", interfaces, connect: async () => { throw new Error("test failure"); },
    })).rejects.toThrow("test failure");
    expect((await probeLocalService("10.0.0.2", "en5", 22, {
      platform: "darwin", interfaces, connect: async () => "connection_refused",
    })).result).toBe("connection_refused");
  });

  it("uses the selected local source address and destroys the socket without sending a payload", async () => {
    let socket!: net.Socket;
    const call = vi.spyOn(net.Socket.prototype, "connect").mockImplementation(function (this: net.Socket) {
      socket = this;
      queueMicrotask(() => this.emit("connect"));
      return this;
    });
    const write = vi.spyOn(net.Socket.prototype, "write");
    try {
      const result = await probeLocalService("10.0.0.2", "en5", 8080, { platform: "darwin", interfaces });
      expect(call).toHaveBeenCalledWith({ host: "10.0.0.2", port: 8080, localAddress: "10.0.0.1" });
      expect(socket.destroyed).toBe(true);
      expect(write).not.toHaveBeenCalled();
      expect(result.result).toBe("tcp_connected");
    } finally { call.mockRestore(); write.mockRestore(); }
  });
});