import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createHash, webcrypto } from "node:crypto";
import { HubGovernanceTelemetry } from "./HubGovernanceTelemetry";
import { canonicalGovernance } from "@/lib/hub-governance-telemetry";
const owner = "00000000-0000-4000-8000-000000000001";
vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({
  authSource: "platform", userId: "00000000-0000-4000-8000-000000000001",
  userEmail: "local@example.invalid", isLoaded: true, isSignedIn: true, apiSessionStatus: "ready",
  getApiToken: async () => "fixture-only",
}) }));
const clients: QueryClient[] = [];
beforeEach(() => vi.stubGlobal("crypto", webcrypto));
afterEach(() => { cleanup(); clients.forEach(c => c.clear()); clients.length = 0; vi.unstubAllGlobals(); });
it("registers, retries an uncertain response with the same ID, displays the receipt and reloads from the local namespace", async () => {
  let saved = false, posts = 0;
  const inputs: any[] = [];
  const project = { id: 3, name: "Observed local project", createdAt: new Date().toISOString() };
  const preimage = { projectId: 3, sequence: 1, eventType: "local.project.create", outcome: "recorded",
    proposalId: null, agentId: null, toolId: null, action: null, policyDigest: null, policyVersion: null,
    actor: `platform:${owner}`, payloadHash: "a".repeat(64), detail: { identityDomain: "platform", ownerUserId: owner },
    predecessorHash: "0".repeat(64), createdAt: project.createdAt };
  const receiptHash = createHash("sha256").update(canonicalGovernance(preimage)).digest("hex");
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
    if (url === "/api/platform/hub-governor/projects" && options?.method === "POST") {
      inputs.push(JSON.parse(options.body as string)); posts++; saved = true;
      return posts === 1 ? json({ error: "uncertain" }, 503) :
        json({ identityDomain: "platform", ownerUserId: owner, project, replayed: true });
    }
    if (url === "/api/platform/hub-governor/projects")
      return json({ identityDomain: "platform", ownerUserId: owner, projects: saved ? [project] : [], truncated: false });
    if (url === "/api/platform/hub-governor/evidence?projectId=3") return json({
      exportFormat: "guardian-local-governor-v1", identityDomain: "platform", ownerUserId: owner,
      projectId: 3, proposals: [], approvals: [], receipts: [{ ...preimage, id: 1, receiptHash }],
      chainHead: receiptHash, disclaimer: "Registration only; not execution or enforcement.",
    });
    return json({ error: "unavailable" }, 404);
  });
  vi.stubGlobal("fetch", fetcher);
  function mount() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); clients.push(client);
    return render(<QueryClientProvider client={client}><HubGovernanceTelemetry /></QueryClientProvider>);
  }
  const view = mount();
  fireEvent.change(screen.getByLabelText("New local project name"), { target: { value: project.name } });
  fireEvent.click(screen.getByRole("button", { name: "Register local project" }));
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Register local project" }));
  await screen.findByText("Ownership receipts");
  expect(inputs).toHaveLength(2); expect(inputs[1]).toEqual(inputs[0]);
  expect(Object.keys(inputs[0]).sort()).toEqual(["name", "requestId"]);
  expect((screen.getByLabelText("New local project name") as HTMLInputElement).value).toBe("");
  expect(screen.getByText("local.project.create")).toBeTruthy();
  view.unmount(); mount();
  await screen.findByRole("option", { name: /Observed local project/ });
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "3" } });
  await waitFor(() => expect(screen.getByText("Ownership receipts")).toBeTruthy());
  expect(fetcher.mock.calls.every(([url]) => url === "/api/hub/health" || url.startsWith("/api/platform/hub-governor/"))).toBe(true);
});