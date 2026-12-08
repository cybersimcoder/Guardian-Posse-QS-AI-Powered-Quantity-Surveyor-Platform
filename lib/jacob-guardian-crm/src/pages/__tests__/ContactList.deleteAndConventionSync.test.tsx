import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ContactList from "../ContactList";

const mockContacts = [
  { id: 10, firstName: "Diana", lastName: "West", email: "dwest@manhattanlegacyservice.com", company: "Manhattan Legacy Service", title: "Owner", stage: "prospect", cmmcPosture: "none", omegaScore: 0.04, tags: [] },
  { id: 11, firstName: "Diana", lastName: "West", email: "dwest@manhattanlegacyservice.com", company: "Manhattan Legacy Service", title: "Owner", stage: "prospect", cmmcPosture: "none", omegaScore: 0.04, tags: [] },
  { id: 12, firstName: "Mike", lastName: "Pearson", email: "mike.pearson@emcbc.doe.gov", company: "US Department of Energy", title: "Assistant Director", stage: "prospect", cmmcPosture: "none", omegaScore: 0.5, tags: [] },
];

vi.mock("@workspace/api-client-react", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useListCrmContacts: () => ({
      data: mockContacts,
      isLoading: false,
      isError: false,
      isFetching: false,
      refetch: vi.fn(),
    }),
    useCreateCrmContact: () => ({
      mutateAsync: vi.fn(),
      isPending: false,
    }),
  };
});

const crmFetchMock = vi.fn();
vi.mock("@/lib/crm-api", () => ({
  crmFetch: (...args: unknown[]) => crmFetchMock(...args),
}));

vi.mock("@/components/ContactImportDialog", () => ({ default: () => null }));
vi.mock("@/components/tags/CrmTagInput", () => ({ default: () => null }));
vi.mock("@/components/ContactAssigneeSelect", () => ({ default: () => null }));

function renderContactList() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ContactList />
    </QueryClientProvider>,
  );
}

describe("ContactList duplicate deletion and convention contact migration", () => {
  beforeEach(() => {
    crmFetchMock.mockReset();
    crmFetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url === "/api/convention/unlinked-summary") {
        return { ok: true, status: 200, json: async () => ({ totalNamed: 2, linkedCount: 1, unlinkedCount: 1 }) };
      }
      if (url === "/api/convention/sync-all-contacts" && init?.method === "POST") {
        return { ok: true, status: 200, json: async () => ({ ok: true, summary: { created: 1, updated: 0, unchanged: 1, skipped: 0, needs_review: 0 } }) };
      }
      if (url === "/api/crm/contacts/11" && init?.method === "DELETE") {
        return { ok: true, status: 204, json: async () => ({}) };
      }
      return { ok: false, status: 404, json: async () => ({ error: "Not found" }) };
    });
  });

  it("highlights duplicate contacts and deletes a confirmed duplicate via DELETE /api/crm/contacts/:id", async () => {
    renderContactList();

    expect(screen.getByTestId("badge-duplicate-10")).toBeInTheDocument();
    expect(screen.getByTestId("badge-duplicate-11")).toBeInTheDocument();
    expect(screen.queryByTestId("badge-duplicate-12")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("button-delete-contact-11"));
    expect(await screen.findByRole("heading", { name: /Delete Contact/i })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("button-confirm-delete-contact"));
    await waitFor(() => {
      expect(crmFetchMock).toHaveBeenCalledWith("/api/crm/contacts/11", { method: "DELETE" });
    });
  });

  it("shows the convention migration banner and moves unlinked convention contacts into Contacts", async () => {
    renderContactList();

    const moveBtn = await screen.findByTestId("button-sync-convention-contacts");
    fireEvent.click(moveBtn);

    await waitFor(() => {
      expect(crmFetchMock).toHaveBeenCalledWith("/api/convention/sync-all-contacts", { method: "POST" });
    });
    expect(await screen.findByText(/Convention contacts moved: 1 created/i)).toBeInTheDocument();
  });
});
