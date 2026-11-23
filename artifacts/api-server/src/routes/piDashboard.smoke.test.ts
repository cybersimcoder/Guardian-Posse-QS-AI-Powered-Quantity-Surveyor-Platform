import express from "express";
import { once } from "node:events";
import { runInNewContext } from "node:vm";
import { describe, it, expect } from "vitest";
import router from "./piDashboard.js";

describe("Pi dashboard metrics", () => {
  it("serves both installed prefixes and shows live, stale, unavailable and unauthorized without inventing values", async () => {
    const app = express();
    app.use(["/api", "/api-server/api"], router);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const addr = server.address();
      if (!addr || typeof addr === "string") throw new Error("No test listener");
      const origin = `http://127.0.0.1:${addr.port}`;
      for (const prefix of ["/api", "/api-server/api"]) {
        const status = await fetch(origin + prefix + "/pi-status");
        expect(status.headers.get("cache-control")).toBe("no-store");
        const response = await fetch(origin + prefix + "/pi-dashboard");
        expect(response.status).toBe(200);
        const html = await response.text();
        expect(html).toContain("#ffd23f");
        const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
        expect(script).toBeTruthy();
        function element() {
          return { textContent: "", className: "checking", style: {}, dataset: {}, append() {}, replaceChildren() {} };
        }
        const elements = new Map<string, ReturnType<typeof element>>();
        const get = (id: string) => {
          if (!elements.has(id)) elements.set(id, element());
          return elements.get(id)!;
        };
        const sample = { ts: new Date().toISOString(), hostname: "fixture-pi", ips: [],
          cpu: { pct: 17, cores: 4 }, mem: { pct: 42 }, temp_c: 41, disk: { pct: 23 } };
        const calls: string[] = [];
        let reply = () => new Response(null, { status: 503 });
        const context = {
          window: { location: { pathname: prefix + "/pi-dashboard" } },
          document: { createElement: element, getElementById: get },
          AbortSignal, setInterval() {},
          fetch: async (path: string) => { calls.push(path); return path.endsWith("/pi-status") ? reply() : new Response(null, { status: 403 }); },
        };
        // Invoke the shipped browser code with deterministic fixture responses.
        await runInNewContext(script!, context);
        const poll = () => runInNewContext("pollStatus()", context);
        expect(get("dashboard").dataset).toMatchObject({ state: "unavailable" });
        expect(get("st-api").textContent).toBe("unauthorized");
        reply = () => Response.json(sample);
        await poll();
        expect(get("dashboard").dataset).toMatchObject({ state: "live" });
        expect(get("cpuPct").textContent).toBe("17%");
        expect(get("diskPct").textContent).toBe("23%");
        expect(get("lastUpdate").textContent).toContain(new Date(sample.ts).toLocaleString());
        reply = () => Response.json({ ...sample, ts: new Date(Date.now() - 60_000).toISOString(), cpu: { pct: 99 } });
        await poll();
        expect(get("dashboard").dataset).toMatchObject({ state: "stale" });
        expect(get("cpuPct").textContent).toBe("17%");
        reply = () => new Response(null, { status: 503 });
        await poll();
        expect(get("lastUpdate").textContent).toContain("last sample");
        reply = () => new Response(null, { status: 401 });
        await poll();
        expect(get("dashboard").dataset).toMatchObject({ state: "unauthorized" });
        expect(html).toContain(".root[data-state=unauthorized] .main");
        reply = () => Response.json({ ...sample, disk: null });
        await poll();
        expect(get("dashboard").dataset).toMatchObject({ state: "live" });
        expect(get("diskPct").textContent).toBe("N/A");
        expect(calls[0]).toBe(prefix + "/pi-status");
      }
    } finally {
      server.close();
      server.closeAllConnections();
    }
  });
});
