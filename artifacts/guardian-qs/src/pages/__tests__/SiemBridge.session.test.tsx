import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const session = vi.hoisted(() => ({ status: "loading", signedIn: true, owner: "fixture" }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({
  isSignedIn: session.signedIn, apiSessionStatus: session.status,
  userId: session.owner, authSource: "clerk", apiSessionEpoch: 1,
}) }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ Authorization: "Bearer fixture" }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
import SiemBridge from "../SiemBridge";
const clients: QueryClient[] = [];
function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}><SiemBridge /></QueryClientProvider>);
}
beforeEach(() => { session.status = "loading"; session.signedIn = true; session.owner = "fixture"; });
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); vi.unstubAllGlobals(); });
const reply = (input: RequestInfo | URL) => {
  const path = String(input);
  return new Response(JSON.stringify(path.includes("/events") ? { count: 0, events: [] }
    : path.includes("/targets") ? { targets: [] }
    : { note: "Fixture", json_event: {}, cef_string: "", target_configs: {} }));
};
describe("SIEM verified-session admission", () => {
  it("does not query or poll protected endpoints during exchange", () => {
    const send = vi.fn(); vi.stubGlobal("fetch", send); show();
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByText(/Connect your verified API session/)).toBeTruthy();
  });
  it("does not query protected endpoints for a signed-out visitor", () => {
    session.status = "ready"; session.signedIn = false;
    const send = vi.fn(); vi.stubGlobal("fetch", send); show();
    expect(send).not.toHaveBeenCalled();
  });
  it("reads all three endpoints with the verified bearer once ready", async () => {
    session.status = "ready";
    const send = vi.fn<typeof fetch>(async input => reply(input)); vi.stubGlobal("fetch", send); show();
    await waitFor(() => expect(send).toHaveBeenCalledTimes(3));
    for (const [, options] of send.mock.calls) expect(options).toEqual(expect.objectContaining({
      credentials: "omit", cache: "no-store", headers: { Authorization: "Bearer fixture" },
    }));
  });
});
