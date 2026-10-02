import { describe, expect, it, vi } from "vitest";
import express from "express";
import { pool } from "@workspace/db";
import router, { parseMacHubArp } from "./lna.js";
import * as discovery from "../services/localLanDiscovery.js";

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

  it("does not create a scan session when native discovery cannot run", async () => {
    const query = vi.spyOn(pool, "query").mockRejectedValue(new Error("DB must not be touched"));
    const native = vi.spyOn(discovery, "discoverLocalLan").mockRejectedValue(new Error("MAC_HUB_REQUIRED"));
    const app = express(); app.use(express.json()); app.use(router);
    const server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server.once("listening", resolve));
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("test server not bound");
      const response = await fetch(`http://127.0.0.1:${address.port}/lna/scan`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      expect(response.status).toBe(409);
      expect(query).not.toHaveBeenCalled();
    } finally {
      await new Promise<void>(resolve => server.close(() => resolve()));
      query.mockRestore(); native.mockRestore();
    }
  });
});