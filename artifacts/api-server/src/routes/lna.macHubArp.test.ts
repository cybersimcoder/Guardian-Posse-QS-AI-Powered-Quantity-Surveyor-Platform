import { describe, expect, it } from "vitest";
import { parseMacHubArp } from "./lna.js";

describe("Mac Hub LAN discovery", () => {
  it("identifies connected Raspberry Pi neighbors by OUI and hostname", () => {
    const devices = parseMacHubArp([
      "? (192.168.1.42) at b8:27:eb:12:34:56 on en0 ifscope [ethernet]",
      "gp-pi-arcs.local (192.168.1.43) at aa:bb:cc:dd:ee:ff on en0 ifscope [ethernet]",
      "router.local (192.168.1.1) at 10:20:30:40:50:60 on en0 ifscope [ethernet]",
      "? (192.168.1.99) at (incomplete) on en0 ifscope [ethernet]",
    ].join("\n"));

    expect(devices).toHaveLength(3);
    expect(devices.filter((device) => device.is_pi).map((device) => device.ip)).toEqual([
      "192.168.1.42",
      "192.168.1.43",
    ]);
    expect(devices[2]).toMatchObject({ hostname: "router.local", is_pi: false, is_rogue: false });
  });
});