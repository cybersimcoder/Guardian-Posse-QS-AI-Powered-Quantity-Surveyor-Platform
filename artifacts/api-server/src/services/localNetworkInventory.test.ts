import { describe, expect, it, vi } from "vitest";
import { collectLocalNetworkInventory, parseLinuxRoutes, parseLinuxVlans, parseMacRoutes, parseMacVlans } from "./localNetworkInventory.js";

const links = `en0: flags=8863<UP,BROADCAST,RUNNING,SIMPLEX,MULTICAST> mtu 1500
  ether 00:11:22:33:44:55
vlan12: flags=8843<UP,BROADCAST,RUNNING,SIMPLEX,MULTICAST> mtu 1500
  vlan: 12 vlanpcp: 0 parent interface: en0
`;
const routes = `Routing tables
Internet:
Destination        Gateway            Flags           Netif Expire
default            192.168.68.1        UGScg             en0
10.0.0/24          link#12             UCS               en5
Internet6:
Destination        Gateway            Flags           Netif Expire
default            fe80::1%en0         UGcg              en0
fe80::%utun0/64    link#14             UcI               utun0
`;
describe("read-only local network inventory", () => {
  it("reads explicit macOS VLAN IDs and parents rather than guessing from names", () => {
    expect(parseMacVlans(links)).toEqual([{ name: "vlan12", vlanId: 12, parent: "en0" }]);
    expect(parseMacVlans("en0.20: flags=1<UP> mtu 1500")).toEqual([]);
    expect(() => parseMacVlans("unrecognized output")).toThrow();
  });
  it("retains both network families, VPN routes and static links without changing the default route", () => {
    const result = parseMacRoutes(routes);
    expect(result).toHaveLength(4);
    expect(result[0]).toMatchObject({ destination: "0.0.0.0/0", gateway: "192.168.68.1", interface: "en0" });
    expect(result[1]).toMatchObject({ destination: "10.0.0/24", gateway: null, interface: "en5" });
    expect(result[3]).toMatchObject({ family: "IPv6", destination: "fe80::%utun0/64", interface: "utun0" });
  });
  it("supports older netstat column layouts", () => {
    expect(parseMacRoutes("Internet:\nDestination Gateway Flags Refs Use Netif Expire\ndefault 10.0.0.1 UGSc 2 0 en4\n")[0]?.interface).toBe("en4");
  });
  it("reads Linux VLAN metadata and route table names from JSON", () => {
    expect(parseLinuxVlans(JSON.stringify([{ ifindex: 2, ifname: "eth0" }, { ifname: "guest",
      link_index: 2, linkinfo: { info_kind: "vlan", info_data: { id: 30 } } }]))).toEqual([{ name: "guest", vlanId: 30, parent: "eth0" }]);
    expect(parseLinuxRoutes('[{"dst":"default","gateway":"10.0.0.1","dev":"eth0","table":100}]', "IPv4")[0])
      .toMatchObject({ destination: "0.0.0.0/0", table: "100", interface: "eth0" });
  });
  it("keeps successful interfaces and VLANs when route collection fails", async () => {
    const run = vi.fn(async (program: string) => {
      if (program === "/sbin/ifconfig") return links;
      throw Error("private diagnostic");
    });
    const result = await collectLocalNetworkInventory({ platform: "darwin", interfaces: () => ({}), run });
    expect(result.vlans).toHaveLength(1);
    expect(result.sources.find(source => source.id === "vlans")?.state).toBe("available");
    expect(result.sources.find(source => source.id === "routes-v4")?.state).toBe("unavailable");
    expect(JSON.stringify(result)).not.toContain("private diagnostic");
    expect(run.mock.calls.map(call => call[0])).toEqual(["/sbin/ifconfig", "/usr/sbin/netstat"]);
    expect(result.collectionDurationMs).toBeGreaterThanOrEqual(0);
  });
  it("preserves IPv4 results when Linux IPv6 is unavailable", async () => {
    const result = await collectLocalNetworkInventory({ platform: "linux", interfaces: () => ({}),
      run: async (_program, args) => { if (args.includes("-6")) throw Error("IPv6 read failed"); return "[]"; } });
    expect(result.sources.find(source => source.id === "routes-v4")?.state).toBe("available");
    expect(result.sources.find(source => source.id === "routes-v6")?.state).toBe("unavailable");
  });
  it("does not execute commands on unsupported platforms", async () => {
    const run = vi.fn();
    const result = await collectLocalNetworkInventory({ platform: "win32", interfaces: () => ({}), run });
    expect(run).not.toHaveBeenCalled();
    expect(result.sources.filter(source => source.state === "unavailable")).toHaveLength(3);
  });
});
