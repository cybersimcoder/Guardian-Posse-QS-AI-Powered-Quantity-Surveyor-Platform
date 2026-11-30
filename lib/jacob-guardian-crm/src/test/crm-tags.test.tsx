import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

const h = vi.hoisted(() => ({
  tags: ["Convention contact", "CMMC"] as string[],
  contact: vi.fn(), update: vi.fn(), conv: vi.fn(), link: vi.fn(),
}));
vi.mock("wouter", () => ({ Link: ({ href, children, ...r }: any) => <a href={href} {...r}>{children}</a> }));
vi.mock("@/lib/gp-auth", () => ({ useGpAuthState: () => ({ status: "ready", subject: "u1", token: "t" }) }));
vi.mock("@/components/ContactJourney", () => ({ authScope: () => "clerk:u1" }));
vi.mock("@workspace/api-client-react", () => ({
  useListCrmTags: () => ({ data: h.tags }),
  getListCrmTagsQueryKey: () => ["/api/crm/tags"],
  useGetCrmContact: () => h.contact(),
  getGetCrmContactQueryKey: (id: number) => [`/api/crm/contacts/${id}`],
  useUpdateCrmContact: () => ({ mutateAsync: h.update, isPending: false }),
  useGetConventionContact: () => h.conv(),
  getGetConventionContactQueryKey: (id: string) => [`/api/convention/interactions/${id}/contact`],
  useLinkConventionContact: () => ({ mutateAsync: h.link, isPending: false }),
}));

import CrmTagInput from "@/components/tags/CrmTagInput";
import ContactTagsEditor from "@/components/tags/ContactTagsEditor";
import ConventionContactDetails from "@/components/tags/ConventionContactDetails";

const wrap = (n: any) => render(<QueryClientProvider client={new QueryClient()}>{n}</QueryClientProvider>);
function Harness({ init = [] as string[], onSubmit = vi.fn() }) {
  const [v, setV] = useState(init);
  return <form onSubmit={e => { e.preventDefault(); onSubmit(); }}><CrmTagInput value={v} onChange={setV} /><span data-testid="val">{JSON.stringify(v)}</span></form>;
}
const val = () => JSON.parse(screen.getByTestId("val").textContent!);
const contact = { id: 7, firstName: "Ada", lastName: "Hale", stage: "qualified", tags: ["CMMC"], omegaScore: 0, createdAt: "", updatedAt: "" };
beforeEach(() => { vi.clearAllMocks(); });

describe("CrmTagInput", () => {
  it("adds via Enter without submitting, reuses catalog casing, dedups, removes, clears", () => {
    const submit = vi.fn();
    wrap(<Harness onSubmit={submit} />);
    const input = screen.getByTestId("input-tag");
    fireEvent.change(input, { target: { value: "  cmmc " } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(submit).not.toHaveBeenCalled();
    expect(val()).toEqual(["CMMC"]);
    fireEvent.change(input, { target: { value: "Cmmc" } });
    fireEvent.click(screen.getByTestId("button-add-tag"));
    expect(screen.getByTestId("text-tag-error").textContent).toMatch(/already/);
    expect((input as HTMLInputElement).value).toBe("Cmmc");
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.click(screen.getByTestId("button-suggest-tag-Convention contact"));
    expect(val()).toEqual(["CMMC", "Convention contact"]);
    fireEvent.click(screen.getByTestId("button-remove-tag-CMMC"));
    expect(val()).toEqual(["Convention contact"]);
    fireEvent.click(screen.getByTestId("button-clear-tags"));
    expect(val()).toEqual([]);
    expect(submit).not.toHaveBeenCalled();
  });
  it("rejects blank, overlong and >50 tags", () => {
    wrap(<Harness init={Array.from({ length: 50 }, (_, i) => `t${i}`)} />);
    fireEvent.click(screen.getByTestId("button-add-tag"));
    expect(screen.getByTestId("text-tag-error").textContent).toMatch(/Enter a tag/);
    fireEvent.change(screen.getByTestId("input-tag"), { target: { value: "x".repeat(201) } });
    fireEvent.click(screen.getByTestId("button-add-tag"));
    expect(screen.getByTestId("text-tag-error").textContent).toMatch(/200/);
    fireEvent.change(screen.getByTestId("input-tag"), { target: { value: "new" } });
    fireEvent.click(screen.getByTestId("button-add-tag"));
    expect(screen.getByTestId("text-tag-error").textContent).toMatch(/50/);
    expect(val()).toHaveLength(50);
  });
});

describe("ContactTagsEditor", () => {
  it("keeps an unsaved draft on refresh and reloads latest tags when discarded", async () => {
    h.contact.mockReturnValue({ data: contact, isLoading: false, isError: false });
    const view = wrap(<ContactTagsEditor contactId={7} />);
    fireEvent.change(screen.getByTestId("input-tag"), { target: { value: "Draft" } });
    fireEvent.keyDown(screen.getByTestId("input-tag"), { key: "Enter" });
    h.contact.mockReturnValue({ data: { ...contact, tags: ["Changed elsewhere"] }, isLoading: false, isError: false });
    view.rerender(<QueryClientProvider client={new QueryClient()}><ContactTagsEditor contactId={7} /></QueryClientProvider>);
    expect(screen.getByText("Draft")).toBeTruthy();
    expect((screen.getByTestId("button-save-tags") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId("button-discard-tags"));
    expect(screen.getByText("Changed elsewhere")).toBeTruthy();
    expect(screen.queryByText("Draft")).toBeNull();
    expect(h.update).not.toHaveBeenCalled();
  });
  it("saves only tags and keeps edits on failure", async () => {
    h.contact.mockReturnValue({ data: contact, isLoading: false, isError: false });
    h.update.mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce({ ...contact, tags: ["CMMC", "VIP"] });
    wrap(<ContactTagsEditor contactId={7} />);
    fireEvent.change(screen.getByTestId("input-tag"), { target: { value: "VIP" } });
    fireEvent.keyDown(screen.getByTestId("input-tag"), { key: "Enter" });
    fireEvent.click(screen.getByTestId("button-save-tags"));
    await screen.findByTestId("text-tags-save-error");
    expect(h.update).toHaveBeenCalledWith({ id: 7, data: { tags: ["CMMC", "VIP"] } });
    expect(screen.getByText("VIP")).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-save-tags"));
    await screen.findByText("Tags saved.");
  });
  it("shows load error distinctly", () => {
    h.contact.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch: vi.fn() });
    wrap(<ContactTagsEditor contactId={7} />);
    screen.getByTestId("status-tags-error");
  });
});

describe("ConventionContactDetails", () => {
  it("never links automatically; matched requires confirmation", async () => {
    h.conv.mockReturnValue({ data: { status: "matched", contact }, isLoading: false, isError: false });
    h.link.mockResolvedValue({ status: "linked", contact });
    wrap(<ConventionContactDetails interactionId="i1" />);
    expect(h.link).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("button-link-convention-contact"));
    await waitFor(() => expect(h.link).toHaveBeenCalledWith({ id: "i1" }));
  });
  it("loading, error, needs_review states", () => {
    h.conv.mockReturnValue({ isLoading: true });
    const a = wrap(<ConventionContactDetails interactionId="i1" />);
    screen.getByTestId("status-convention-contact-loading"); a.unmount();
    h.conv.mockReturnValue({ isLoading: false, isError: true, refetch: vi.fn() });
    const b = wrap(<ConventionContactDetails interactionId="i1" />);
    screen.getByTestId("status-convention-contact-error"); b.unmount();
    h.conv.mockReturnValue({ isLoading: false, isError: false, data: { status: "needs_review", contact: null } });
    wrap(<ConventionContactDetails interactionId="i1" />);
    screen.getByTestId("status-convention-contact-review");
    expect(screen.queryByTestId("button-link-convention-contact")).toBeNull();
  });
  it("linked shows contact and inline tag editor", () => {
    h.conv.mockReturnValue({ isLoading: false, isError: false, data: { status: "linked", contact } });
    h.contact.mockReturnValue({ data: contact, isLoading: false, isError: false });
    wrap(<ConventionContactDetails interactionId="i1" />);
    expect(screen.getByTestId("link-convention-full-contact").getAttribute("href")).toBe("/contacts/7");
    screen.getByTestId("contact-tags-editor-7");
  });
});
