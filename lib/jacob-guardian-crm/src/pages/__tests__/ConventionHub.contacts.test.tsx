import { cleanup, fireEvent, render as rtlRender, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import ConventionHub from "../ConventionHub";
vi.mock("@/lib/gp-auth", () => ({
  getGpSessionToken: () => "convention-test-session",
  useGpAuthState: () => ({ status: "ready", subject: "convention-test-user", token: "convention-test-session" }),
}));
const render = (ui: React.ReactNode) => rtlRender(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>,
);

const trip = { id: "doe-oct-2026", name: "ETEBA 2026", venue: "Venue to be confirmed", city: "Knoxville, TN",
  startDate: "2026-10-27", endDate: "2026-10-29", boothNumber: "TBD", description: "", status: "upcoming", crtaReceiptHash: "genesis", createdAt: "" };
const stats = { total: 0, demos: 0, leads: 0, meetings: 0, contacts: 0, hot: 0, warm: 0, avgScore: 0, receiptsIssued: 0 };
const response = (data: unknown, status = 200) => ({ ok: status < 400, status, json: async () => data });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("ETEBA conference contacts", () => {
  it("saves phone input, shows the saved dial link and retains it after remount", async () => {
    const saved: any[] = [];
    const api = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/bootstrap")) return response({ ok: true, trip });
      if (url.endsWith("/interactions") && init?.method === "POST") {
        const data = JSON.parse(String(init.body));
        const interaction = { ...data, id: "test-contact", tripId: trip.id, ts: "2026-10-27T14:00:00Z", chainPosition: 1 };
        saved.push(interaction);
        expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer convention-test-session");
        return response({ ok: true, interaction, crmContact: { status: "created", contactId: 17 }, governor: { score: 1, classification: "cold" }, nucleus: { receiptId: "demo-id", payloadHash: "hash" }, chain: { position: 1, hash: "hash", prevHash: null } });
      }
      if (url.endsWith("/interactions")) return response([...saved]);
      if (url.endsWith("/trips")) return response([trip]);
      return response({ trip, stats });
    });
    vi.stubGlobal("fetch", api);
    const view = render(<ConventionHub />);
    expect(await screen.findByText("ETEBA 2026")).toBeInTheDocument();
    expect(screen.getByText(/Knoxville, TN/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Log Interaction" }));
    const phone = screen.getByLabelText("Phone Number");
    expect(phone).toHaveAttribute("type", "tel");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Test Operator" } });
    fireEvent.change(phone, { target: { value: "+1 865 555 0100 ext. 12" } });
    fireEvent.click(screen.getByRole("button", { name: "Log · Score · Encode · Chain" }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].attendeePhone).toBe("+1 865 555 0100 ext. 12");
    expect(await screen.findByRole("link", { name: "Open contact" })).toHaveAttribute("href", "/contacts/17");
    view.unmount();
    render(<ConventionHub />);
    await waitFor(() => {
      if (!screen.queryByRole("link", { name: "+1 865 555 0100 ext. 12" }))
        fireEvent.click(screen.getByRole("button", { name: /Test Operator/ }));
      expect(screen.getByRole("link", { name: "+1 865 555 0100 ext. 12" })).toHaveAttribute("href", "tel:+1 865 555 0100 ext. 12");
    });
  });
  it("shows an error instead of proceeding as though conference bootstrap succeeded", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ error: "unavailable" }, 503)));
    render(<ConventionHub />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/saved records have not been cleared/);
    expect(screen.queryByText("ETEBA 2026")).not.toBeInTheDocument();
  });
  it("offers an authenticated sync for retained contacts and reports review counts", async () => {
    const api = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/sync-contacts")) {
        expect(init?.method).toBe("POST");
        expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer convention-test-session");
        return response({ ok: true, summary: { created: 2, updated: 1, unchanged: 3, skipped: 1, needs_review: 1 } });
      }
      if (url.endsWith("/bootstrap")) return response({ ok: true, trip });
      if (url.endsWith("/trips")) return response([trip]);
      if (url.endsWith("/interactions")) return response([]);
      return response({ trip, stats });
    });
    vi.stubGlobal("fetch", api);
    render(<ConventionHub />);
    await screen.findByText("ETEBA 2026");
    fireEvent.click(screen.getByRole("button", { name: "Sync saved contacts" }));
    expect(await screen.findByRole("status")).toHaveTextContent("2 created, 1 updated, 3 already synced, 1 unnamed, 1 need review");
  });
});
