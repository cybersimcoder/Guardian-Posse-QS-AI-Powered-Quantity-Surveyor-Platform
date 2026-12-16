import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CrmDataRoute } from "../CrmDataRoute";
import { useGpAuthState } from "@/lib/gp-auth";

const authMock = vi.hoisted(() => ({
  state: { status: "loading" as string, subject: null as string | null, error: null as string | null, retryAt: null as number | null },
  retry: vi.fn(),
  queryCount: 0,
}));

vi.mock("@/lib/gp-auth", () => ({
  useGpAuthState: () => authMock.state,
  retryClerkSession: authMock.retry,
}));

function DataPage() {
  const auth = useGpAuthState();
  const { data } = useQuery({
    queryKey: ["crm-data-route-test", auth.subject],
    queryFn: async () => {
      authMock.queryCount += 1;
      return `private CRM record for ${auth.subject}`;
    },
  });
  const [draft, setDraft] = useState("");

  return (
    <div>
      <p>{data}</p>
      <label>
        Draft <input value={draft} onChange={event => setDraft(event.target.value)} />
      </label>
    </div>
  );
}

function renderGate(clerkAvailable = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const result = render(
    <QueryClientProvider client={client}>
      <CrmDataRoute component={DataPage} clerkAvailable={clerkAvailable} />
    </QueryClientProvider>,
  );
  return { ...result, client };
}

describe("CRM data route auth gate", () => {
  afterEach(() => vi.useRealTimers());
  beforeEach(() => {
    authMock.state = { status: "loading", subject: null, error: null, retryAt: null };
    authMock.retry.mockReset();
    authMock.queryCount = 0;
  });

  it("does not mount CRM queries before GP auth is ready and launches them when ready", async () => {
    const { rerender, client } = renderGate();

    expect(screen.getByTestId("crm-auth-gate")).toBeInTheDocument();
    expect(screen.queryByText(/private CRM record/)).not.toBeInTheDocument();
    expect(authMock.queryCount).toBe(0);

    act(() => {
      authMock.state = { status: "ready", subject: "actor-a", error: null, retryAt: null };
    });
    rerender(
      <QueryClientProvider client={client}>
        <CrmDataRoute component={DataPage} clerkAvailable={false} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("private CRM record for actor-a")).toBeInTheDocument();
    expect(authMock.queryCount).toBe(1);
  });

  it("retains same-actor drafts during refresh and hides the previous actor page until the new actor is ready", async () => {
    authMock.state = { status: "ready", subject: "actor-a", error: null, retryAt: null };
    const { rerender, client } = renderGate();

    expect(await screen.findByText("private CRM record for actor-a")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Draft"), { target: { value: "unsaved work" } });

    act(() => {
      authMock.state = { status: "loading", subject: "actor-a", error: null, retryAt: null };
    });
    rerender(
      <QueryClientProvider client={client}>
        <CrmDataRoute component={DataPage} clerkAvailable={false} />
      </QueryClientProvider>,
    );
    expect(screen.getByLabelText("Draft")).toHaveValue("unsaved work");

    act(() => {
      authMock.state = { status: "loading", subject: "actor-b", error: null, retryAt: null };
    });
    rerender(
      <QueryClientProvider client={client}>
        <CrmDataRoute component={DataPage} clerkAvailable={false} />
      </QueryClientProvider>,
    );
    expect(screen.queryByLabelText("Draft")).not.toBeInTheDocument();
    expect(screen.queryByText(/private CRM record/)).not.toBeInTheDocument();

    act(() => {
      authMock.state = { status: "ready", subject: "actor-b", error: null, retryAt: null };
    });
    rerender(
      <QueryClientProvider client={client}>
        <CrmDataRoute component={DataPage} clerkAvailable={false} />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("private CRM record for actor-b")).toBeInTheDocument();
    expect(screen.getByLabelText("Draft")).toHaveValue("");
  });

  it("does not render Clerk sign-in UI when the provider is unavailable", () => {
    authMock.state = { status: "signed-out", subject: null, error: null, retryAt: null };
    renderGate(false);
    expect(screen.getByTestId("crm-auth-gate")).toHaveTextContent(/sign in to access guardian crm data/i);
    expect(screen.queryByTestId("button-crm-sign-in")).not.toBeInTheDocument();
  });

  it("shows the GP auth error and exposes the session retry action", () => {
    authMock.state = { status: "error", subject: "actor-a", error: "Session exchange failed", retryAt: null };
    renderGate();
    expect(screen.getByTestId("crm-auth-gate")).toHaveTextContent("Session exchange failed");
    fireEvent.click(screen.getByTestId("button-crm-auth-retry"));
    expect(authMock.retry).toHaveBeenCalledOnce();
  });

  it("enables retry when the cooldown expires without navigation", async () => {
    vi.useFakeTimers();
    authMock.state = { status: "error", subject: "actor-a", error: "Session unavailable", retryAt: Date.now() + 4000 };
    renderGate();
    expect(screen.getByTestId("button-crm-auth-retry")).toBeDisabled();
    await act(async () => { await vi.advanceTimersByTimeAsync(4001); });
    expect(screen.getByTestId("button-crm-auth-retry")).toBeEnabled();
    fireEvent.click(screen.getByTestId("button-crm-auth-retry"));
    expect(authMock.retry).toHaveBeenCalledOnce();
  });

  it("does not show an animated loading icon after sign-out", () => {
    authMock.state = { status: "signed-out", subject: null, error: null, retryAt: null };
    renderGate();
    expect(screen.getByTestId("crm-auth-gate").querySelector(".animate-spin")).toBeNull();
  });

  it("offers bounded-bootstrap recovery without mounting private CRM pages", () => {
    authMock.state = { status: "error", subject: null, error: "Sign-in service did not finish loading", retryAt: null };
    renderGate(true);
    expect(screen.getByTestId("button-crm-reload-sign-in")).toBeInTheDocument();
    expect(screen.queryByText(/private CRM record/)).not.toBeInTheDocument();
    expect(authMock.queryCount).toBe(0);
    fireEvent.click(screen.getByTestId("button-crm-auth-retry"));
    expect(authMock.retry).toHaveBeenCalledOnce();
  });
});