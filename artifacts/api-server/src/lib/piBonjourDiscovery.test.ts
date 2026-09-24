import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import type { ChildProcess } from "node:child_process";
import { describe, expect, it, vi } from "vitest";
import {
  discoverNearbyPiServices,
  parsePiBonjourBrowse,
  parsePiBonjourResolve,
} from "./piBonjourDiscovery.js";

function fakeChild(): ChildProcess & { stdout: PassThrough; kill: ReturnType<typeof vi.fn> } {
  const child = new EventEmitter() as ChildProcess & {
    stdout: PassThrough;
    kill: ReturnType<typeof vi.fn>;
  };
  child.stdout = new PassThrough();
  child.kill = vi.fn(() => {
    queueMicrotask(() => child.emit("close", null, "SIGTERM"));
    return true;
  });
  return child;
}

describe("Pi Bonjour discovery parsers", () => {
  it("accepts only fixed service browse rows and deduplicates sanitized instances", () => {
    const rows = [
      "Timestamp     A/R Flags if Domain Service Type Instance Name",
      "10:00:00.000 Add 2 4 local. _gp-pi._tcp. Field Pi",
      "10:00:00.001 Add 2 4 local. _gp-pi._tcp. field pi",
      "10:00:00.002 Add 2 4 local. _other._tcp. Ignore",
      "10:00:00.003 Add 2 4 local. _gp-pi._tcp. Bad/Instance",
    ].join("\n");
    expect(parsePiBonjourBrowse(rows)).toEqual(["Field Pi"]);
  });

  it("parses bounded host, port, and an advisory role hint only", () => {
    expect(parsePiBonjourResolve(
      "Field Pi",
      "Field Pi._gp-pi._tcp.local. can be reached at pi-hub.local.:4812 (interface 4)\nrole=sovereign",
    )).toEqual({
      instance: "Field Pi",
      hostname: "pi-hub.local",
      port: 4812,
      roleHint: "sovereign",
    });
    expect(parsePiBonjourResolve("Unknown", "role=admin")).toEqual({
      instance: "Unknown",
      hostname: null,
      port: null,
      roleHint: null,
    });
  });
});

describe("bounded native Bonjour browser", () => {
  it("uses only fixed dns-sd commands, caps/deduplicates, and resolves candidates", async () => {
    const calls: { command: string; args: readonly string[] }[] = [];
    const resolveChildren: ReturnType<typeof fakeChild>[] = [];
    const spawnProcess = vi.fn((command: string, args: readonly string[]) => {
      calls.push({ command, args });
      const child = fakeChild();
      if (args[0] === "-B") {
        queueMicrotask(() => child.stdout.write([
          "10:00 Add 2 4 local. _gp-pi._tcp. Field Pi\n",
          "10:01 Add 2 4 local. _gp-pi._tcp. field pi\n",
          "10:02 Add 2 4 local. _gp-pi._tcp. Another Pi\n",
        ].join("")));
      } else {
        resolveChildren.push(child);
        queueMicrotask(() => {
          child.stdout.write(`${args[1]}._gp-pi._tcp.local. can be reached at hub.local.:4812 (interface 4)\nrole=pentest\n`);
        });
      }
      return child;
    });
    const candidates = await discoverNearbyPiServices({
      platform: "darwin",
      spawnProcess,
      browseMs: 5,
      resolveMs: 1_000,
      maxCandidates: 1,
    });
    expect(candidates).toEqual([{
      instance: "Field Pi",
      hostname: "hub.local",
      port: 4812,
      roleHint: "pentest",
    }]);
    expect(calls).toEqual([
      { command: "/usr/bin/dns-sd", args: ["-B", "_gp-pi._tcp", "local"] },
      { command: "/usr/bin/dns-sd", args: ["-L", "Field Pi", "_gp-pi._tcp", "local"] },
    ]);
    expect(resolveChildren[0].kill).toHaveBeenCalledWith("SIGTERM");
  });

  it("keeps timed-out candidates unresolved and parallelizes the capped resolve set", async () => {
    await expect(discoverNearbyPiServices({ platform: "linux" })).rejects.toThrow("mac_hub_required");
    let resolveCount = 0;
    const spawnProcess = vi.fn((_command: string, args: readonly string[]) => {
      const child = fakeChild();
      if (args[0] === "-B") {
        queueMicrotask(() => {
          child.stdout.write(Array.from({ length: 8 }, (_, index) =>
            `10:00 Add 2 4 local. _gp-pi._tcp. Field Pi ${index}\n`).join(""));
          child.emit("close", 0, null);
        });
      } else {
        resolveCount += 1;
        queueMicrotask(() => child.stdout.write("role=sovereign\n"));
      }
      return child;
    });
    const start = Date.now();
    const candidates = await discoverNearbyPiServices({
      platform: "darwin",
      spawnProcess,
      browseMs: 20,
      resolveMs: 40,
    });
    expect(resolveCount).toBe(8);
    expect(candidates).toHaveLength(8);
    expect(candidates.every((candidate) =>
      candidate.hostname === null && candidate.port === null && candidate.roleHint === "sovereign")).toBe(true);
    expect(Date.now() - start).toBeLessThan(250);
  });

  it("reports an explicit discovery failure when spawning the Bonjour binary fails", async () => {
    await expect(discoverNearbyPiServices({
      platform: "darwin",
      spawnProcess: () => { throw new Error("spawn failed"); },
      browseMs: 5,
    })).rejects.toThrow("bonjour_unavailable");
  });
});