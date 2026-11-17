import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import CMVault from "./cm-vault";

const auth = vi.hoisted(() => ({
  authSource: "clerk", userId: "fixture-user", userEmail: "fixture@example.test",
  isLoaded: true, isSignedIn: true, apiSessionStatus: "ready", apiSessionEpoch: 1,
  getApiToken: async () => "fixture-only-token",
}));
const toast = vi.hoisted(() => vi.fn());
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
function page() {
  const location = memoryLocation({ path: "/projects/7/cm-vault" });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><Router hook={location.hook}><CMVault /></Router></QueryClientProvider>);
}
beforeEach(() => { sessionStorage.clear(); vi.stubGlobal("crypto", webcrypto); });
afterEach(() => { cleanup(); onlineManager.setOnline(true); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.clearAllMocks(); auth.apiSessionStatus = "ready"; });

describe("CM Vault client operation wiring", () => {
  it("routes every existing mutation through retained custody with automatic retries disabled", () => {
    const source = readFileSync("src/pages/project/cm-vault.tsx", "utf8");
    expect(source.match(/useMutation\(\{/g)).toHaveLength(9);
    expect(source.match(/return cmRequest\(/g)).toHaveLength(9);
    expect(source.match(/retry: false/g)).toHaveLength(9);
    expect(source.match(/networkMode: "always"/g)).toHaveLength(9);
    expect(source.match(/result\.reconciled/g)).toHaveLength(9);
    expect(source.match(/result\.cleanupWarning/g)).toHaveLength(9);
    expect(source).not.toMatch(/method: "(?:POST|DELETE)", headers: apiHeaders/);
  });
  it("retains across an unmount, blocks edited resubmission and refreshes after a committed 409", async () => {
    const posts: RequestInit[] = [];
    let token = "";
    const send = vi.fn<typeof fetch>().mockImplementation(async (_, init) => {
      if (!init?.method) return Response.json([]);
      posts.push(init);
      const id = new Headers(init.headers).get("Idempotency-Key")!;
      if (posts.length === 1) { token = id; throw new TypeError("lost fixture reply"); }
      expect(id).toBe(token);
      return Response.json({ error: "cm_operation_already_committed", operationId: id, receiptId: 9 },
        { status: 409, headers: { "X-CM-Operation-Id": id } });
    });
    vi.stubGlobal("fetch", send);
    const open = async () => {
      fireEvent.mouseDown(screen.getByRole("tab", { name: /Software Repos/ }));
      fireEvent.click(screen.getByRole("tab", { name: /Software Repos/ }));
      fireEvent.click(await screen.findByRole("button", { name: "New Repo" }));
    };
    let rendered = page(); await open();
    fireEvent.change(screen.getByPlaceholderText("d-and-d-control-system"), { target: { value: "fixture-repo" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Repo" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringContaining("unconfirmed") })));
    expect(posts).toHaveLength(1);
    rendered.unmount(); rendered = page(); await open();
    fireEvent.change(screen.getByPlaceholderText("d-and-d-control-system"), { target: { value: "changed" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Repo" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringContaining("unchanged inputs") })));
    expect(posts).toHaveLength(1);
    fireEvent.change(screen.getByPlaceholderText("d-and-d-control-system"), { target: { value: "fixture-repo" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Repo" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: "Previously committed repository confirmed; records refreshed" }));
    expect(posts).toHaveLength(2); expect(sessionStorage.length).toBe(0);
    expect(screen.queryByRole("button", { name: "Create Repo" })).toBeNull();
    rendered.unmount();
  });
  it("does not defer an offline submission or send it automatically on reconnect", async () => {
    onlineManager.setOnline(false);
    let mutations = 0;
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockImplementation(async (_, init) => {
      if (!init?.method) return Response.json([]);
      mutations++; throw new TypeError("synthetic offline transport");
    }));
    page();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Software Repos/ }));
    fireEvent.click(screen.getByRole("tab", { name: /Software Repos/ }));
    fireEvent.click(await screen.findByRole("button", { name: "New Repo" }));
    fireEvent.change(screen.getByPlaceholderText("d-and-d-control-system"), { target: { value: "offline-fixture" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Repo" }));
    await waitFor(() => expect(mutations).toBe(1));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({
      title: "CM creation needs review", description: expect.stringContaining("unconfirmed"),
    })));
    expect(sessionStorage.length).toBe(1);
    onlineManager.setOnline(true);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(mutations).toBe(1);
    expect(sessionStorage.length).toBe(1);
  });
  it("keeps the known-commit cleanup warning visible instead of replacing it with an ordinary success toast", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockImplementation(async (_, init) =>
      init?.method ? Response.json({ id: 1 }, { headers: {
        "X-CM-Operation-Id": new Headers(init.headers).get("Idempotency-Key")!,
      } }) : Response.json([])));
    vi.spyOn(Storage.prototype, "removeItem").mockImplementationOnce(() => { throw new Error("synthetic storage failure"); });
    page();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Software Repos/ }));
    fireEvent.click(screen.getByRole("tab", { name: /Software Repos/ }));
    fireEvent.click(await screen.findByRole("button", { name: "New Repo" }));
    fireEvent.change(screen.getByPlaceholderText("d-and-d-control-system"), { target: { value: "cleanup-fixture" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Repo" }));
    await waitFor(() => expect(toast).toHaveBeenLastCalledWith({ title: "CM committed; local key cleanup needs review" }));
    expect(sessionStorage.length).toBe(1);
    expect(screen.queryByRole("button", { name: "Create Repo" })).toBeNull();
  });
});
