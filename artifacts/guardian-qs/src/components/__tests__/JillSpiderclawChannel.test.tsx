// @vitest-environment jsdom
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({
  auth: {} as any, request: vi.fn(), rows: {} as Record<string, any[]>,
  failCatalog: false, failHistory: false, failSend: false,
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => s.auth }));
vi.mock("@/lib/spiderclaw-request", () => ({ spiderclawRequest: s.request }));
vi.mock("@/components/JillPiReportingStatus", () => ({ default: () => null }));
vi.mock("@/components/JillLocalNetworkInventory", () => ({ default: () => <section data-testid="local-network-inventory-fixture" /> }));
vi.mock("@/components/JillCloudTelemetry", () => ({ default: () => <section data-testid="jill-cloud-telemetry">Public cloud observation fixture</section> }));
import JillSpiderclawChannel from "../JillSpiderclawChannel";

const plans = ["layer2", "layer3", "firewall", "evidence", "platform"].map((id) => ({
  id, title: `${id} guidance`, focus: `Review ${id}`, steps: [`Inspect approved ${id} observations.`],
  collect: ["Source, timestamp and human review"], cautions: ["No CUI or network execution"],
  destination: "/hub-network-control",
}));
const evidence = { status: "RECORDED", id: 42, eventId: "synthetic-event-a", receiptHash: "a".repeat(64),
  governance: "LINKED", receiverAdmission: "NOT_VERIFIED" };
function result(body: any) {
  const cloud = body.mode === undefined && body.approvedNonCui === true;
  return { topic: body.topic, plan: plans.find((plan) => plan.id === body.topic),
    answer: cloud ? "A cloud-model answer, not device evidence." : body.mode === "local-model" ? "A local-model answer, not device evidence." : "A reference response, not an inference.",
    source: cloud ? "cloud-model" : body.mode === "local-model" ? "local-model" : "reference-guide",
    model: cloud ? "gpt-5-mini" : body.mode === "local-model" ? "synthetic-model" : null, generatedAt: "2026-12-02T12:00:00Z",
    deviceObserved: false, changesExecuted: false, rawContentRetained: false, evidence };
}
beforeEach(() => {
  Object.assign(s.auth, { isLoaded: true, isSignedIn: true, apiSessionStatus: "ready", authSource: "platform",
    userId: "synthetic-a", apiSessionIdentity: "platform:synthetic-a", apiSessionEpoch: 1 });
  s.rows = {}; s.failCatalog = false; s.failHistory = false; s.failSend = false;
  s.request.mockReset().mockImplementation(async (path: string, options?: RequestInit) => {
    if (path.endsWith("/catalog")) {
      if (s.failCatalog) throw new Error("Catalog unavailable");
      return { plans, deviceObserved: false };
    }
    if (path.includes("verifyId=")) return { id: 42, bindingValid: true, governance: "UNVERIFIED", receiverAdmission: "NOT_VERIFIED" };
    if (path.startsWith("/agent/inference-audit")) {
      if (s.failHistory) throw new Error("History unavailable");
      return { rows: s.rows[s.auth.userId] ?? [] };
    }
    if (path.endsWith("/guidance") || path.endsWith("/cloud-guidance")) {
      if (s.failSend) throw new Error("Model or audit unavailable. No reply substituted.");
      const body = JSON.parse(String(options?.body));
      s.rows[s.auth.userId] = [{ id: 42, created_at: "2026-12-02T12:00:00Z", route: `sc-jill/networking/${body.topic}`,
        source_kind: body.mode !== "reference" ? "model" : "deterministic", outcome: "succeeded", model: "synthetic",
        event_id: evidence.eventId, receipt_hash: evidence.receiptHash, prompt_hash: "b".repeat(64), response_hash: "c".repeat(64) }];
      return result(body);
    }
    throw new Error(`Unexpected fixture path: ${path}`);
  });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function mount(hub = false) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const loc = memoryLocation({ path: "/jacob" });
  const ui = () => <QueryClientProvider client={qc}><Router hook={loc.hook}><JillSpiderclawChannel runningOnHub={hub} /></Router></QueryClientProvider>;
  const r = render(ui());
  return { ...r, rerenderSession: () => r.rerender(ui()) };
}
async function ready() { await screen.findByTestId("button-topic-layer2"); }
describe("Jill and SpiderClaw networking channel", () => {
  it("requests real cloud guidance only after a question and non-CUI approval, retaining metadata across reloads", async () => {
    const r = mount();
    await ready();
    expect(screen.getByTestId("status-channel-mode").textContent).toContain("Cloud AI");
    expect(screen.getByTestId("jill-cloud-telemetry")).toBeTruthy();
    expect(screen.queryByTestId("button-mode-local-model")).toBeNull();
    fireEvent.click(screen.getByTestId("button-topic-layer3"));
    expect((screen.getByTestId("button-send-request") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-question"), { target: { value: "Explain VLANs and return routes using synthetic examples." } });
    expect((screen.getByTestId("button-send-request") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-approved-non-cui"));
    fireEvent.click(screen.getByTestId("button-send-request"));
    expect((await screen.findByTestId("result-guidance")).textContent).toContain("A cloud-model answer");
    expect(screen.getByTestId("result-guidance").textContent).toContain("gpt-5-mini");
    expect(screen.getByTestId("result-evidence")).toBeTruthy();
    expect(await screen.findByTestId("activity-row-42")).toBeTruthy();
    expect(s.request).toHaveBeenCalledWith("/jill/networking/cloud-guidance", expect.objectContaining({
      method: "POST", body: JSON.stringify({ topic: "layer3", question: "Explain VLANs and return routes using synthetic examples.", approvedNonCui: true }),
    }));
    expect(s.request.mock.calls.some(([path]) => path === "/jill/networking/guidance")).toBe(false);
    r.unmount();
    mount();
    await ready();
    expect(screen.queryByTestId("result-guidance")).toBeNull();
    expect(await screen.findByTestId("activity-row-42")).toBeTruthy();
    expect(screen.queryByText("A cloud-model answer, not device evidence.")).toBeNull();
  });
  it("keeps an unsent cloud question through same-account session renewal and clears consent on edits", async () => {
    const r = mount(); await ready();
    fireEvent.change(screen.getByTestId("input-question"), { target: { value: "Explain synthetic VLAN routing." } });
    fireEvent.click(screen.getByTestId("checkbox-approved-non-cui"));
    s.auth.apiSessionStatus = "loading"; r.rerenderSession();
    expect(screen.getByDisplayValue("Explain synthetic VLAN routing.")).toBeTruthy();
    s.auth.apiSessionStatus = "ready"; r.rerenderSession();
    expect((screen.getByTestId("checkbox-approved-non-cui") as HTMLInputElement).checked).toBe(true);
    fireEvent.change(screen.getByTestId("input-question"), { target: { value: "Explain synthetic return routing." } });
    expect((screen.getByTestId("checkbox-approved-non-cui") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByTestId("button-send-request") as HTMLButtonElement).disabled).toBe(true);
  });
  it("retains real request metadata while keeping raw replies out of reloaded history", async () => {
    const r = mount(true);
    await ready();
    expect(screen.queryByTestId("jill-cloud-telemetry")).toBeNull();
    fireEvent.click(screen.getByTestId("button-send-request"));
    expect((await screen.findByTestId("result-guidance")).textContent).toContain("A reference response");
    expect(screen.getByTestId("result-evidence").textContent).toContain("not signature authentication");
    expect(await screen.findByTestId("activity-row-42")).toBeTruthy();
    expect(s.request).toHaveBeenCalledWith("/jill/networking/guidance", expect.objectContaining({
      method: "POST", body: JSON.stringify({ topic: "layer2", mode: "reference" }),
    }));
    expect(screen.getByTestId("link-plan-destination").getAttribute("href")).toBe("/hub-network-control");
    r.unmount();
    mount(true); await ready();
    expect(await screen.findByTestId("activity-row-42")).toBeTruthy();
    expect(screen.queryByText("A reference response, not an inference.")).toBeNull();
  });
  it("requires an explicit local-model question and non-CUI consent", async () => {
    mount(true); await ready();
    fireEvent.click(screen.getByTestId("button-mode-local-model"));
    const send = screen.getByTestId("button-send-request") as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("input-question"), { target: { value: "Explain return routing with synthetic addresses." } });
    expect(send.disabled).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-approved-non-cui"));
    expect(send.disabled).toBe(false);
    fireEvent.change(screen.getByTestId("input-question"), { target: { value: "Explain approved IPv6 return routing with synthetic addresses." } });
    expect((screen.getByTestId("checkbox-approved-non-cui") as HTMLInputElement).checked).toBe(false);
    expect(send.disabled).toBe(true);
    fireEvent.click(screen.getByTestId("checkbox-approved-non-cui"));
    fireEvent.click(send);
    expect((await screen.findByTestId("result-guidance")).textContent).toContain("A local-model answer");
    const [, options] = s.request.mock.calls.find(([path]) => path.endsWith("/guidance"))!;
    expect(JSON.parse(options.body)).toMatchObject({ mode: "local-model", approvedNonCui: true });
  });
  it("requires actual readback rather than promoting a LINKED record to authenticated", async () => {
    mount(true); await ready();
    fireEvent.click(screen.getByTestId("button-send-request"));
    await screen.findByTestId("result-evidence");
    expect(screen.queryByTestId("governance-readback")).toBeNull();
    fireEvent.click(screen.getByTestId("button-verify-governance"));
    const readback = await screen.findByTestId("governance-readback");
    expect(readback.textContent).toContain("UNVERIFIED");
    expect(readback.textContent).toContain("MATCHED");
    expect(readback.textContent).toContain("NOT_VERIFIED");
    expect(s.request).toHaveBeenCalledWith("/agent/inference-audit?verifyId=42", expect.objectContaining({ cache: "no-store" }));
  });
  it("rejects mismatched verification records instead of showing authenticated success", async () => {
    const original = s.request.getMockImplementation()!;
    s.request.mockImplementation((path: string, options?: RequestInit) => path.includes("verifyId=")
      ? Promise.resolve({ id: 99, bindingValid: true, governance: "AUTHENTICATED", receiverAdmission: "NOT_VERIFIED" })
      : original(path, options));
    mount(true); await ready(); fireEvent.click(screen.getByTestId("button-send-request"));
    await screen.findByTestId("result-evidence"); fireEvent.click(screen.getByTestId("button-verify-governance"));
    await screen.findByText("Invalid governance readback; no verification is claimed.");
    expect(screen.queryByTestId("governance-readback")).toBeNull();
  });
  it("never displays a successful reply after a failed request", async () => {
    s.failSend = true;
    mount(true); await ready();
    fireEvent.click(screen.getByTestId("button-send-request"));
    expect((await screen.findByTestId("error-send")).textContent).toContain("No successful response is shown");
    expect(screen.queryByTestId("result-guidance")).toBeNull();
    s.failSend = false;
    fireEvent.click(screen.getByTestId("button-send-request"));
    expect(await screen.findByTestId("result-guidance")).toBeTruthy();
  });
  it("labels failed history reads instead of implying empty activity", async () => {
    s.failHistory = true;
    mount(true); await ready();
    expect(await screen.findByTestId("error-activity")).toBeTruthy();
    expect(screen.queryByTestId("text-activity-empty")).toBeNull();
  });
  it("shows catalog errors and retries real loading rather than using fabricated plans", async () => {
    s.failCatalog = true;
    mount();
    expect(await screen.findByTestId("error-catalog")).toBeTruthy();
    expect(screen.queryByTestId("button-topic-layer2")).toBeNull();
    s.failCatalog = false;
    fireEvent.click(screen.getByTestId("button-retry-catalog"));
    await ready();
  });
  it("does not make requests without a ready account session", async () => {
    s.auth.apiSessionStatus = "error";
    mount(true);
    expect(screen.getByTestId("status-session")).toBeTruthy();
    expect((screen.getByTestId("button-send-request") as HTMLButtonElement).disabled).toBe(true);
    expect(s.request).not.toHaveBeenCalled();
  });
  it("clears typed questions, replies and private activity on an account switch", async () => {
    const r = mount(true); await ready();
    fireEvent.click(screen.getByTestId("button-send-request"));
    expect(await screen.findByTestId("activity-row-42")).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-mode-local-model"));
    fireEvent.change(screen.getByTestId("input-question"), { target: { value: "Former operator question" } });
    Object.assign(s.auth, { userId: "synthetic-b", apiSessionIdentity: "platform:synthetic-b", apiSessionEpoch: 2 });
    r.rerenderSession(); await ready();
    expect(screen.queryByDisplayValue("Former operator question")).toBeNull();
    expect(screen.queryByTestId("result-guidance")).toBeNull();
    await waitFor(() => expect(screen.queryByTestId("activity-row-42")).toBeNull());
  });
  it("ignores late responses after an account switch", async () => {
    const original = s.request.getMockImplementation()!;
    let complete: (value: unknown) => void = () => {};
    s.request.mockImplementation((path, options) => path.endsWith("/guidance")
      ? new Promise((resolve) => { complete = resolve; }) : original(path, options));
    const r = mount(true); await ready();
    fireEvent.click(screen.getByTestId("button-send-request"));
    Object.assign(s.auth, { userId: "synthetic-b", apiSessionIdentity: "platform:synthetic-b", apiSessionEpoch: 2 });
    r.rerenderSession(); await ready();
    await act(async () => { complete({ ...result({ topic: "layer2", mode: "reference" }), answer: "Former account private answer" }); });
    expect(screen.queryByText("Former account private answer")).toBeNull();
    expect(screen.queryByTestId("result-guidance")).toBeNull();
  });
});
