import { afterEach, describe, expect, it, vi } from "vitest";
import type { Message } from "./customerCommsPolicy.js";
const proxy = vi.hoisted(() => vi.fn());
vi.mock("@replit/connectors-sdk", () => ({
  ReplitConnectors: class { createProxyFetch() { return proxy; } },
}));
import { customerCommsMail } from "./customerCommsMail.js";
afterEach(() => { vi.restoreAllMocks(); proxy.mockReset(); });
describe("email dispatch deadline", () => {
  it("does not start a send when identity resolves after cancellation and revocation", async () => {
    let resolve!: (email: string) => void;
    vi.spyOn(customerCommsMail, "profile").mockReturnValue(new Promise(r => { resolve = r; }));
    const controller = new AbortController();
    const send = customerCommsMail.send("owner@example.com", {} as Message, controller.signal);
    const rejected = expect(send).rejects.toMatchObject({ name: "AbortError" });
    controller.abort(); // deadline releases locks; authority may now be revoked
    resolve("owner@example.com");
    await rejected;
    expect(proxy).not.toHaveBeenCalled();
  });
  it("passes cancellation through credential lookup and provider fetch", async () => {
    vi.spyOn(customerCommsMail, "profile").mockResolvedValue("owner@example.com");
    proxy.mockResolvedValue(new Response(JSON.stringify({ id: "provider123" })));
    const controller = new AbortController();
    await customerCommsMail.send("owner@example.com", {
      id: "synthetic", recipient: "peer@example.com", subject: "Fixture", body: "Synthetic only",
    } as Message, controller.signal);
    expect(proxy.mock.calls[0][1].signal).toBe(controller.signal);
    expect(proxy.mock.calls[0][1].method).toBe("POST");
  });
});
