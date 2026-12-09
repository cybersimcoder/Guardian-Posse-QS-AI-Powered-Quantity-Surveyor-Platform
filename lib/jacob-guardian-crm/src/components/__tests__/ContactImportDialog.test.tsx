import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { useRef, useState } from "react";

const customFetch = vi.fn();
vi.mock("@workspace/api-client-react", () => ({ customFetch: (...a: unknown[]) => customFetch(...a) }));

import ContactImportDialog from "../ContactImportDialog";

const CSV = "firstName,lastName,email\nMara,Okafor,mara@kestrel.io\nLen,Ruiz,len@ridge.co\n";
const rows = (status: "ready" | "imported") => [
  { row: 2, name: "Mara Okafor", company: "Kestrel", email: "mara@kestrel.io", status },
  { row: 3, name: "Len Ruiz", company: "Ridge", email: "len@ridge.co", status: "duplicate", reason: "Email already exists" },
];
const preview = { mode: "preview", rows: rows("ready"), summary: { total: 2, ready: 1, duplicates: 1, invalid: 0, imported: 0 } };
const imported = { mode: "import", rows: rows("imported"), summary: { total: 2, ready: 0, duplicates: 1, invalid: 0, imported: 1 } };

function setup() {
  const qc = new QueryClient();
  const inv = vi.spyOn(qc, "invalidateQueries");
  render(<QueryClientProvider client={qc}><ContactImportDialog open onOpenChange={() => {}} /></QueryClientProvider>);
  return { inv };
}
async function pick(text = CSV, name = "contacts.csv") {
  fireEvent.change(screen.getByTestId("input-import-file"), { target: { files: [new File([text], name, { type: "text/csv" })] } });
  await waitFor(() => expect(screen.getByTestId("text-import-filename")).toHaveTextContent(name));
}
const body = (i: number) => JSON.parse((customFetch.mock.calls[i][1] as RequestInit).body as string);

afterEach(() => customFetch.mockReset());

describe("ContactImportDialog", () => {
  it.each(["escape", "close"] as const)("returns focus to the import trigger after %s", async method => {
    function Harness() {
      const [open, setOpen] = useState(false);
      const triggerRef = useRef<HTMLButtonElement>(null);
      return <><button ref={triggerRef} onClick={() => setOpen(true)}>IMPORT CSV</button>
        <ContactImportDialog open={open} onOpenChange={setOpen} returnFocusRef={triggerRef} /></>;
    }
    render(<QueryClientProvider client={new QueryClient()}><Harness /></QueryClientProvider>);
    const trigger = screen.getByRole("button", { name: "IMPORT CSV" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    if (method === "escape") fireEvent.keyDown(dialog, { key: "Escape", code: "Escape" });
    else fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("does not mistake multiline notes for more than 500 contacts", async () => {
    setup();
    const multiline = 'firstName,lastName,notes\nAlex,Tester,"' + "retained note\n".repeat(600) + '"';
    await pick(multiline);
    customFetch.mockResolvedValueOnce(preview);
    fireEvent.click(screen.getByTestId("button-import-preview"));
    await screen.findByTestId("status-import-2");
    expect(body(0)).toEqual({ csv: multiline, mode: "preview" });
  });

  it("previews then imports with explicit confirmation and invalidates queries", async () => {
    const { inv } = setup();
    expect(screen.getByTestId("button-import-confirm")).toBeDisabled();
    await pick();
    customFetch.mockResolvedValueOnce(preview);
    fireEvent.click(screen.getByTestId("button-import-preview"));
    expect(await screen.findByTestId("status-import-3")).toHaveTextContent("duplicate");
    expect(screen.getByText("Email already exists")).toBeInTheDocument();
    expect(body(0)).toEqual({ csv: CSV, mode: "preview" });
    expect(customFetch.mock.calls[0][0]).toBe("/api/crm/contacts/import");
    expect(inv).not.toHaveBeenCalled();

    customFetch.mockResolvedValueOnce(imported);
    fireEvent.click(screen.getByTestId("button-import-confirm"));
    expect(await screen.findByTestId("text-import-complete")).toHaveTextContent(/No outreach/);
    expect(body(1).mode).toBe("import");
    expect(screen.getByTestId("status-import-2")).toHaveTextContent("imported");
    expect(screen.getByTestId("text-summary-imported")).toHaveTextContent("1");
    expect(inv).toHaveBeenCalled();
  });

  it("disables import when invalid rows exist", async () => {
    setup();
    await pick();
    customFetch.mockResolvedValueOnce({ ...preview, rows: [{ row: 2, name: "", company: "", email: "x", status: "invalid", reason: "Missing name" }], summary: { total: 1, ready: 0, duplicates: 0, invalid: 1, imported: 0 } });
    fireEvent.click(screen.getByTestId("button-import-preview"));
    expect(await screen.findByText("Missing name")).toBeInTheDocument();
    expect(screen.getByTestId("button-import-confirm")).toBeDisabled();
  });

  it("shows server 422 error and allows retry", async () => {
    setup();
    await pick();
    customFetch.mockResolvedValueOnce(preview);
    fireEvent.click(screen.getByTestId("button-import-preview"));
    await screen.findByTestId("status-import-2");
    customFetch.mockRejectedValueOnce(Object.assign(new Error("HTTP 422"), { data: { error: "Row 2 invalid" } }));
    fireEvent.click(screen.getByTestId("button-import-confirm"));
    expect(await screen.findByTestId("text-import-error")).toHaveTextContent("Row 2 invalid");
    customFetch.mockResolvedValueOnce(imported);
    fireEvent.click(screen.getByTestId("button-import-confirm"));
    expect(await screen.findByTestId("text-import-complete")).toBeInTheDocument();
  });

  it("rejects unsupported files and resets stale preview on file change / reset", async () => {
    setup();
    await pick();
    customFetch.mockResolvedValueOnce(preview);
    fireEvent.click(screen.getByTestId("button-import-preview"));
    await screen.findByTestId("status-import-2");
    fireEvent.change(screen.getByTestId("input-import-file"), { target: { files: [new File(["x"], "book.xls")] } });
    expect(await screen.findByTestId("text-import-error")).toHaveTextContent(/\.xlsx/);
    expect(screen.queryByTestId("status-import-2")).toBeNull();
    fireEvent.click(screen.getByTestId("button-import-reset"));
    expect(screen.queryByTestId("text-import-error")).toBeNull();
    expect(screen.getByTestId("text-import-filename")).toHaveTextContent("SELECT CSV OR EXCEL FILE");
    expect(screen.getByTestId("button-import-preview")).toBeDisabled();
  });

  it("reads a real Excel workbook, previews and confirms through the existing API", async () => {
    const { inv } = setup();
    const bytes = readFileSync("src/lib/__fixtures__/contacts.xlsx");
    fireEvent.change(screen.getByTestId("input-import-file"), { target: { files: [new File([bytes], "contacts.xlsx")] } });
    const select = await screen.findByTestId("select-import-sheet");
    await waitFor(() => expect(screen.getByTestId("button-import-preview")).toBeEnabled());
    expect(select).toHaveValue("Contacts");
    expect(customFetch).not.toHaveBeenCalled();
    customFetch.mockResolvedValueOnce(preview);
    fireEvent.click(screen.getByTestId("button-import-preview"));
    await screen.findByTestId("status-import-2");
    expect(body(0).csv).toContain('"00123"');
    expect(body(0).csv).toContain('"Needs ""review"",\ncall later"');
    customFetch.mockResolvedValueOnce(imported);
    fireEvent.click(screen.getByTestId("button-import-confirm"));
    await screen.findByTestId("text-import-complete");
    expect(body(1)).toEqual({ csv: body(0).csv, mode: "import" });
    expect(inv).toHaveBeenCalled();
  });

  it("changing worksheets clears approval and previews only the selected sheet", async () => {
    setup();
    const bytes = readFileSync("src/lib/__fixtures__/contacts.xlsx");
    fireEvent.change(screen.getByTestId("input-import-file"), { target: { files: [new File([bytes], "contacts.xlsx")] } });
    const select = await screen.findByTestId("select-import-sheet");
    await waitFor(() => expect(screen.getByTestId("button-import-preview")).toBeEnabled());
    customFetch.mockResolvedValueOnce(preview);
    fireEvent.click(screen.getByTestId("button-import-preview"));
    await screen.findByTestId("status-import-2");
    fireEvent.change(select, { target: { value: "Other" } });
    expect(screen.getByTestId("button-import-confirm")).toBeDisabled();
    expect(screen.queryByTestId("status-import-2")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("button-import-preview")).toBeEnabled());
    customFetch.mockResolvedValueOnce(preview);
    fireEvent.click(screen.getByTestId("button-import-preview"));
    await screen.findByTestId("status-import-2");
    expect(body(1).csv).toContain('"Second","Person"');
    expect(body(1).csv).not.toContain('"00123"');
  });

  it("rejects corrupt Excel without sending anything", async () => {
    setup();
    fireEvent.change(screen.getByTestId("input-import-file"), { target: { files: [new File(["not an Excel archive"], "broken.xlsx")] } });
    expect(await screen.findByTestId("text-import-error")).toHaveTextContent(/valid, unencrypted/);
    expect(screen.getByTestId("button-import-preview")).toBeDisabled();
    expect(customFetch).not.toHaveBeenCalled();
  });

  it("offers a CSV template download", () => {
    setup();
    const create = vi.fn(() => "blob:contact-template");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("guardian-crm-contacts-template.csv");
    });
    try {
      fireEvent.click(screen.getByTestId("button-download-contact-template"));
      expect(create).toHaveBeenCalledWith(expect.any(Blob));
      expect(click).toHaveBeenCalledOnce();
    } finally {
      click.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
