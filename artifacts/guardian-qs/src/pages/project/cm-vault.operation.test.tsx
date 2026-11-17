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
function recordedResponse(operationId: string, body: Record<string, unknown>, status = 200) {
  const attemptId = "12345678-1234-4234-8234-123456789abc";
  return Response.json({ ...body, cmAttemptCapture: { attemptId, status: "recorded", receiptId: 19 } },
    { status, headers: { "X-CM-Operation-Id": operationId, "X-CM-Attempt-Id": attemptId,
      "X-CM-Attempt-Capture": "recorded", "X-CM-Attempt-Receipt-Id": "19" } });
}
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
    expect(source.match(/toast\(cmSuccessNotification\(result,/g)).toHaveLength(9);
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
      return recordedResponse(id, { error: "cm_operation_already_committed", operationId: id, receiptId: 9 }, 409);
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
      init?.method ? recordedResponse(new Headers(init.headers).get("Idempotency-Key")!, { id: 1 }) : Response.json([])));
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
  it("shows failed reads as unavailable rather than crashing or reporting an empty register", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "unauthorized" }, { status: 401 })));
    page();
    expect((await screen.findByRole("alert")).textContent).toContain("HTTP 401");
    expect(screen.queryByText("No Configuration Items yet")).toBeNull();
    expect(screen.getAllByText("Unknown")).toHaveLength(3);
    expect(screen.queryByText("13/13")).toBeNull();
  });
  it.each(["terminal_unconfirmed", "missing"])("keeps a %s capture warning visible after successful creation and refresh", async status => {
    let mutations = 0;
    const attemptId = "12345678-1234-4234-8234-123456789abc";
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockImplementation(async (_, init) => {
      if (!init?.method) return Response.json([]);
      mutations++;
      return Response.json({ id: 1, ...(status === "missing" ? {} : { cmAttemptCapture: { attemptId, status } }) },
        { headers: { "X-CM-Operation-Id": new Headers(init.headers).get("Idempotency-Key")!,
          "X-CM-Attempt-Id": attemptId, "X-CM-Attempt-Capture": status } });
    }));
    page();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Software Repos/ }));
    fireEvent.click(screen.getByRole("tab", { name: /Software Repos/ }));
    fireEvent.click(await screen.findByRole("button", { name: "New Repo" }));
    fireEvent.change(screen.getByPlaceholderText("d-and-d-control-system"), { target: { value: "capture-fixture" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Repo" }));
    await waitFor(() => expect(toast).toHaveBeenLastCalledWith({
      title: "CM committed; attempt evidence needs review",
      description: expect.stringContaining("Do not repeat the business action"),
    }));
    expect(mutations).toBe(1);
    expect(sessionStorage.length).toBe(0);
    expect(screen.queryByRole("button", { name: "Create Repo" })).toBeNull();
  });
  it("downloads the report using the current bearer and releases its object URL", async () => {
    const create = vi.fn(() => "blob:synthetic-records");
    const revoke = vi.fn();
    const NativeURL = URL;
    vi.stubGlobal("URL", class extends NativeURL {
      static createObjectURL = create; static revokeObjectURL = revoke;
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function(this: HTMLAnchorElement) {
      expect(this.download).toBe("records-mgmt-plan-project-7.md");
    });
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (url, init) => {
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer fixture-only-token");
      expect(init?.credentials).toBe("same-origin");
      return String(url).endsWith("records-export")
        ? new Response("# Synthetic records", { headers: { "content-type": "text/markdown; charset=utf-8" } })
        : Response.json([]);
    });
    vi.stubGlobal("fetch", fetcher); page();
    fireEvent.click(screen.getByRole("button", { name: "Export Records Plan (.md)" }));
    await waitFor(() => expect(click).toHaveBeenCalledOnce());
    expect(create).toHaveBeenCalledOnce(); expect(revoke).toHaveBeenCalledWith("blob:synthetic-records");
  });
  it("distinguishes primary receipts from secondary events in the audit tab", async () => {
    vi.stubGlobal("fetch", vi.fn(async url => Response.json(String(url).includes("/audit?") ? [{
      id: 1, eventType: "governance.execution", userEmail: null, createdAt: "2026-11-17T00:00:00Z",
      metadata: { governance: { actor: "synthetic-actor-hash", actionType: "cm.config-item.create", phase: "execution", outcome: "executed" } },
    }] : [])));
    page();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Audit Trail/ }));
    fireEvent.click(screen.getByRole("tab", { name: /Audit Trail/ }));
    expect(await screen.findByText(/Primary receipt · executed/)).toBeTruthy();
    expect(screen.getByRole("note").textContent).toContain("unmatched starts and missing capture remain unknown");
  });
  it.each(["denied", "rolled_back", "unconfirmed", "prior_commit_observed"])("labels %s attempt observations separately from primary success and secondary events", async outcome => {
    vi.stubGlobal("fetch", vi.fn(async url => Response.json(String(url).includes("/audit?") ? [{
      id: 2, eventType: "cm.attempt.terminal", userEmail: null, createdAt: "2026-11-17T00:00:00Z",
      metadata: { cmAttempt: { actorHash: "a".repeat(64), outcome } },
    }] : [])));
    page();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Audit Trail/ }));
    fireEvent.click(screen.getByRole("tab", { name: /Audit Trail/ }));
    expect(await screen.findByText(`Attempt receipt · ${outcome} · not verified here`)).toBeTruthy();
    expect(screen.queryByText("Secondary event · best effort")).toBeNull();
    expect(screen.queryByText(/Primary receipt · executed/)).toBeNull();
  });
  it("opens repository history with a usable no-baseline tag choice", async () => {
    vi.stubGlobal("fetch", vi.fn(async url => Response.json(String(url).endsWith("/repositories") ? [{
      id: 42, name: "readback-repository", kind: "software", defaultBranch: "main", headHash: null,
    }] : String(url).endsWith("/log") ? [{
      id: 1, commitHash: "c".repeat(40), message: "stored commit", createdAt: "2026-11-17T00:00:00Z",
      treeJson: { "procedure.txt": { inline: "synthetic-tree-content" } },
    }] : String(url).endsWith("/tags") ? [{
      id: 1, name: "v1-fixture", commitHash: "c".repeat(40), baselineId: 6,
    }] : [])));
    page();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Software Repos/ }));
    fireEvent.click(screen.getByRole("tab", { name: /Software Repos/ }));
    fireEvent.click(await screen.findByText("readback-repository"));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByText("None")).toBeTruthy();
    expect(screen.getByPlaceholderText("v1.0.0")).toBeTruthy();
    expect(await screen.findByText(/synthetic-tree-content/)).toBeTruthy();
    expect(await screen.findByText("Baseline #6 (metadata link only)")).toBeTruthy();
  });
  it("shows retained revision payload as escaped read-only text", async () => {
    vi.stubGlobal("fetch", vi.fn(async url => Response.json(String(url).endsWith("/config-items") ? [{
      id: 7, ciNumber: "READ-CI", ciType: "document", title: "Retained inline text", status: "released",
      classification: "non-safety", currentRevId: 4, currentRevLabel: "A",
    }] : String(url).endsWith("/revisions") ? [{
      id: 4, ciId: 7, revLabel: "A", contentHash: "c".repeat(64), message: "retained fixture",
      status: "released", createdAt: "2026-11-17T00:00:00Z",
      payload: { kind: "inline", value: "<script>synthetic-only</script>" },
    }] : [])));
    const { container } = page();
    await screen.findByText("READ-CI");
    fireEvent.click(screen.getByRole("button", { name: /Revs/ }));
    expect(await screen.findByText("<script>synthetic-only</script>")).toBeTruthy();
    expect(container.querySelector("script")).toBeNull();
  });
});
