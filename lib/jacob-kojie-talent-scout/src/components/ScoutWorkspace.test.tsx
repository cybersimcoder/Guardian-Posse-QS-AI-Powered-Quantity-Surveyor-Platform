import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const api = vi.hoisted(() => ({ preview: vi.fn(), imp: vi.fn(), match: vi.fn() }));
vi.mock("@/lib/scout-workspace-api", () => ({
  previewScoutCsv: api.preview, importScoutCsv: api.imp, matchScoutVault: api.match,
  getScoutTracking: vi.fn(), SCOUT_CSV_TEMPLATE: "a,b\r\n",
}));
vi.mock("@/lib/recruiting-forward-plan", () => ({ ownerKey: () => "o1" }));
vi.mock("wouter", () => ({ Link: ({ children, href }: any) => <a href={href}>{children}</a> }));
import { ScoutBulkImport, validateCsvFile } from "./ScoutBulkImport";
import { ScoutPipelineTags } from "./ScoutPipelineTags";
import { ScoutVaultMatches } from "./ScoutVaultMatches";
import { filterByStage } from "@/pages/app/ResumeVault";

const row = (n: number, errors: string[] = [], duplicate = false) => ({ row: n, name: `S${n}`, roleTitle: "R", brief: "b", requirements: "", vertical: "nuclear", status: "paused" as const, duplicate, errors });
const res = (o: any) => ({ rows: [row(1)], valid: 1, duplicates: 0, invalid: 0, imported: 0, committed: false, sequences: [], ...o });
const wrap = (ui: React.ReactNode) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>;
const file = (name = "x.csv") => new File(["name\nA"], name, { type: "text/csv" });
async function pick(f: File) {
  fireEvent.click(screen.getByTestId("button-bulk-scouts"));
  fireEvent.change(await screen.findByTestId("input-csv-file"), { target: { files: [f] } });
}
const mm = (stage: string) => ({ matches: [{ resumeId: 1, scoutId: 9, contactId: 2, candidateName: "A", filename: "a.pdf", sourceScoutName: "S", skills: [], pipeline: [{ id: 1, stage, jobTitle: "J", lastActivityAt: "" }], fit: null }], scanned: 1, eligible: 1, returned: 1, excludedClosed: 0, truncated: false, asOf: "", scoutName: "S" });
afterEach(cleanup);
beforeEach(() => { api.preview.mockReset(); api.imp.mockReset(); api.match.mockReset(); });

describe("bulk import", () => {
  it("validates extension and size", () => {
    expect(validateCsvFile({ name: "a.txt", size: 5 })).toBeTruthy();
    expect(validateCsvFile({ name: "a.csv", size: 1024 * 1024 + 1 })).toBeTruthy();
    expect(validateCsvFile({ name: "a.csv", size: 10 })).toBeNull();
  });
  it("blocks commit on row errors", async () => {
    api.preview.mockResolvedValue(res({ rows: [row(1), row(2, ["bad"])], valid: 1, invalid: 1 }));
    render(wrap(<ScoutBulkImport onImported={vi.fn()} />));
    await pick(file());
    await waitFor(() => expect((screen.getByTestId("button-preview-csv") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-preview-csv"));
    expect(await screen.findByText("bad")).toBeTruthy();
    expect((screen.getByTestId("button-commit-csv") as HTMLButtonElement).disabled).toBe(true);
  });
  it("commits clean preview, shows duplicates, selects first scout; changed file resets preview", async () => {
    api.preview.mockResolvedValue(res({ rows: [row(1), row(2, [], true)], duplicates: 1 }));
    api.imp.mockResolvedValue(res({ imported: 1, duplicates: 1, committed: true, sequences: [{ id: 7, name: "S1" }] }));
    const onImported = vi.fn();
    render(wrap(<ScoutBulkImport onImported={onImported} />));
    await pick(file());
    await waitFor(() => expect((screen.getByTestId("button-preview-csv") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-preview-csv"));
    await screen.findByTestId("panel-preview");
    fireEvent.change(screen.getByTestId("input-csv-file"), { target: { files: [file("y.csv")] } });
    await waitFor(() => expect(screen.queryByTestId("panel-preview")).toBeNull());
    expect((screen.getByTestId("button-commit-csv") as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect((screen.getByTestId("button-preview-csv") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-preview-csv"));
    await screen.findByTestId("panel-preview");
    fireEvent.click(screen.getByTestId("button-commit-csv"));
    expect(await screen.findByTestId("text-import-result")).toBeTruthy();
    expect(onImported).toHaveBeenCalledWith(7);
  });
  it("discards stale preview responses after file change", async () => {
    let resolve!: (v: any) => void;
    api.preview.mockReturnValue(new Promise((r) => { resolve = r; }));
    render(wrap(<ScoutBulkImport onImported={vi.fn()} />));
    await pick(file());
    await waitFor(() => expect((screen.getByTestId("button-preview-csv") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-preview-csv"));
    expect((screen.getByTestId("input-csv-file") as HTMLInputElement).disabled).toBe(true);
    resolve(res({}));
    await waitFor(() => expect(screen.queryByTestId("panel-preview")).toBeTruthy());
  });
});

describe("tags and matches", () => {
  it("renders hired badge and untracked", () => {
    render(<ScoutPipelineTags tracking={{ scoutId: 1, candidateCount: 3, resumeCount: 4, stages: { hired: 1, screening: 2 }, untracked: 1 }} />);
    expect(screen.getByTestId("stage-badge-hired")).toBeTruthy();
    expect(screen.getByText(/Not tracked 1/)).toBeTruthy();
  });
  it("includeClosed toggle refetches with true and shows bounds", async () => {
    api.match.mockResolvedValue({ matches: [], scanned: 5, eligible: 4, returned: 0, excludedClosed: 1, truncated: true, asOf: "", scoutName: "x" });
    render(wrap(<ScoutVaultMatches scoutId={3} />));
    await screen.findByTestId("text-scan-bounds");
    expect(screen.getByText(/truncated/)).toBeTruthy();
    expect(api.match).toHaveBeenCalledWith(3, false, expect.anything());
    fireEvent.click(screen.getByTestId("toggle-include-closed"));
    await waitFor(() => expect(api.match).toHaveBeenCalledWith(3, true, expect.anything()));
  });
  it("vault stage filter keeps personal resumes separate", () => {
    const mk = (id: number, source: string, pipeline: any[]) => ({ id, source, pipeline }) as any;
    const rs = [mk(1, "scout", [{ id: 1, stage: "hired" }]), mk(2, "scout", []), mk(3, "primary", [])];
    expect(filterByStage(rs, "hired").map((r) => r.id)).toEqual([1]);
    expect(filterByStage(rs, "untracked").map((r) => r.id)).toEqual([2]);
    expect(filterByStage(rs, "personal").map((r) => r.id)).toEqual([3]);
  });
  it("treats scout-source self-applications (flag or legacy context) as personal", () => {
    const mk = (id: number, o: any) => ({ id, source: "scout", pipeline: [], context: "Scout X", ...o }) as any;
    const rs = [mk(1, { isSelfApply: true }), mk(2, { context: "Applied to Welder" }), mk(3, {}), mk(4, { isSelfApply: true, pipeline: [{ id: 1, stage: "hired" }] })];
    expect(filterByStage(rs, "personal").map((r) => r.id)).toEqual([1, 2, 4]);
    expect(filterByStage(rs, "untracked").map((r) => r.id)).toEqual([3]);
    expect(filterByStage(rs, "hired")).toEqual([]);
  });
  it("hired to interview freshness: refetch replaces stage badge", async () => {
    api.match.mockResolvedValueOnce(mm("hired")).mockResolvedValue(mm("interview"));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><ScoutVaultMatches scoutId={9} /></QueryClientProvider>);
    await screen.findByTestId("stage-badge-hired");
    await qc.invalidateQueries({ queryKey: ["scout-vault-matches"] });
    await screen.findByTestId("stage-badge-interview");
    expect(screen.queryByTestId("stage-badge-hired")).toBeNull();
  });
});
