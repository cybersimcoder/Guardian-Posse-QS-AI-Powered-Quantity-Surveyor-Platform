// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ResumeBatchUpload } from "./ResumeBatchUpload";
import { uploadScoutResume } from "@/lib/api";
import { setSession, clearSession } from "@/lib/auth";

vi.mock("@/lib/api", () => ({ uploadScoutResume: vi.fn() }));
const up = vi.mocked(uploadScoutResume);
const rec = (f: File) => ({ resume: { id: 1, filename: f.name, fitScore: 80, parsed: { fullName: "Ada" } }, contactId: 1 }) as any;
const f = (name: string, body = "hello", size?: number) => {
  const file = new File([body], name);
  if (size) Object.defineProperty(file, "size", { value: size });
  return file;
};
const tok = (id: string) => `h.${btoa(JSON.stringify({ id }))}.s`;
function mount(scoutId = 1) {
  const qc = new QueryClient();
  const spy = vi.spyOn(qc, "invalidateQueries");
  const ui = (id: number) => <QueryClientProvider client={qc}><ResumeBatchUpload scoutId={id} /></QueryClientProvider>;
  const r = render(ui(scoutId));
  return { ...r, spy, rerenderScout: (id: number) => r.rerender(ui(id)) };
}
const pick = (files: File[]) => fireEvent.change(screen.getByTestId("input-resume-files"), { target: { files } });
const status = (n: string) => screen.getByTestId(`batch-item-${n}`).getAttribute("data-status");

beforeEach(() => { up.mockReset(); setSession({ token: tok("u1"), email: "a@x.com", isAdmin: false }); });
afterEach(() => { cleanup(); clearSession(); });

describe("ResumeBatchUpload", () => {
  it("completes a 12-resume batch sequentially and leaves processing state", async () => {
    up.mockImplementation(async (_s, file) => rec(file));
    mount();
    pick(Array.from({ length: 12 }, (_, i) => f(`resume-${i}.pdf`)));
    await waitFor(() => expect(screen.getByTestId("batch-finished")).toBeTruthy());
    expect(up).toHaveBeenCalledTimes(12);
    expect(screen.getByTestId("batch-counts").textContent).toContain("12 saved");
    expect(screen.queryByText("Processing batch")).toBeNull();
  });
  it("shows the current file and advances after a timed-out file without automatically retrying it", async () => {
    let reject!: (e: Error) => void;
    up.mockImplementationOnce(() => new Promise((_resolve, no) => { reject = no; }))
      .mockImplementation(async (_s, file) => rec(file));
    mount();
    pick([f("stalled.pdf"), f("next.pdf")]);
    await waitFor(() => expect(screen.getByTestId("batch-progress").textContent).toContain("file 1 of 2"));
    expect(screen.getByTestId("batch-progress").textContent).toContain("stalled.pdf");
    reject(Object.assign(new Error("Processing timed out; check saved resumes before retrying."), { code: "resume_upload_timeout" }));
    await waitFor(() => expect(screen.getByTestId("batch-finished")).toBeTruthy());
    expect(status("stalled.pdf")).toBe("failed");
    expect(status("next.pdf")).toBe("saved");
    expect(up).toHaveBeenCalledTimes(2);
  });
  it("stops after storage-readiness failure and never sends the rest of the batch", async () => {
    up.mockRejectedValue(Object.assign(new Error("Candidate history unavailable. No file was parsed or saved."), {
      code: "candidate_history_unavailable", status: 503,
    }));
    mount();
    pick(Array.from({ length: 12 }, (_, i) => f(`resume-${i}.pdf`)));
    await waitFor(() => expect(screen.getByTestId("batch-finished")).toBeTruthy());
    expect(up).toHaveBeenCalledTimes(1);
    expect(status("resume-0.pdf")).toBe("failed");
    expect(screen.getByTestId("batch-counts").textContent).toContain("11 skipped");
    expect(screen.getByTestId("batch-notice").textContent).toContain("Remaining files were not sent");
  });
  it("marks duplicate resumes skipped instead of failed or saved", async () => {
    up.mockRejectedValue(Object.assign(new Error("Already retained"), { code: "duplicate_resume" }));
    mount();
    pick([f("duplicate.pdf")]);
    await waitFor(() => expect(status("duplicate.pdf")).toBe("skipped"));
    expect(screen.getByTestId("batch-item-duplicate.pdf").textContent).toContain("No new copy");
    expect(screen.getByTestId("batch-counts").textContent).toContain("0 saved");
  });
  it("uploads multiple files sequentially and invalidates keys", async () => {
    up.mockImplementation(async (_s, file) => rec(file));
    const { spy } = mount();
    pick([f("a.pdf"), f("b.docx")]);
    await waitFor(() => expect(status("b.docx")).toBe("saved"));
    expect(status("a.pdf")).toBe("saved");
    expect(up).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("batch-counts").textContent).toContain("2 saved");
    const keys = spy.mock.calls.map((c) => (c[0] as any).queryKey[0]);
    expect(keys).toEqual(expect.arrayContaining(["scout-resumes", "recruiting-contacts", "vault"]));
  });

  it("mixed errors, unsupported and oversized never count as success; others still upload", async () => {
    up.mockImplementation(async (_s, file) => { if (file.name === "bad.pdf") throw new Error("Parse failed: corrupt"); return rec(file); });
    mount();
    pick([f("bad.pdf"), f("x.exe"), f("big.pdf", "x", 21 * 1024 * 1024), f("ok.txt")]);
    await waitFor(() => expect(status("ok.txt")).toBe("saved"));
    expect(status("bad.pdf")).toBe("failed");
    expect(screen.getByTestId("batch-item-bad.pdf").textContent).toContain("corrupt");
    expect(screen.getByTestId("batch-item-x.exe").textContent).toContain("Unsupported");
    expect(screen.getByTestId("batch-item-big.pdf").textContent).toContain("20 MB");
    expect(up).toHaveBeenCalledTimes(2);
  });

  it("retry only replays the failed file, never saved ones", async () => {
    let n = 0;
    up.mockImplementation(async (_s, file) => { if (file.name === "b.pdf" && n++ === 0) throw new Error("boom"); return rec(file); });
    mount();
    pick([f("a.pdf"), f("b.pdf")]);
    await waitFor(() => expect(status("b.pdf")).toBe("failed"));
    fireEvent.click(screen.getByTestId("button-retry-b.pdf"));
    await waitFor(() => expect(status("b.pdf")).toBe("saved"));
    expect(up.mock.calls.map((c) => c[1].name)).toEqual(["a.pdf", "b.pdf", "b.pdf"]);
  });

  it("flagged text requires explicit consent; skip does not upload", async () => {
    up.mockImplementation(async (_s, file) => rec(file));
    mount();
    const ssn = "SSN 123-45-6789 and email jane.doe@example.com";
    pick([f("p.txt", ssn), f("q.md", ssn)]);
    await screen.findByTestId("button-upload-anyway");
    expect(up).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("button-skip-file"));
    await screen.findByTestId("button-upload-anyway");
    fireEvent.click(screen.getByTestId("button-upload-anyway"));
    await waitFor(() => expect(status("q.md")).toBe("saved"));
    expect(status("p.txt")).toBe("skipped");
    expect(up).toHaveBeenCalledTimes(1);
  });

  it("text-read failure is explicit, not a bypass", async () => {
    mount();
    const bad = f("r.txt");
    (bad as any).text = () => Promise.reject(new Error("denied"));
    pick([bad]);
    await screen.findByTestId("button-upload-anyway");
    expect(screen.getAllByText(/scan did not run/).length).toBeGreaterThan(0);
    expect(up).not.toHaveBeenCalled();
  });

  it("blocks overlapping batches while one runs", async () => {
    let release: () => void = () => {};
    up.mockImplementation((_s, file) => new Promise((res) => { release = () => res(rec(file)); }));
    mount();
    pick([f("a.pdf")]);
    await waitFor(() => expect(status("a.pdf")).toBe("uploading"));
    expect((screen.getByTestId("input-resume-files") as HTMLInputElement).disabled).toBe(true);
    pick([f("z.pdf")]);
    expect(up).toHaveBeenCalledTimes(1);
    await act(async () => release());
    await waitFor(() => expect(status("a.pdf")).toBe("saved"));
  });

  it("stops queue on scout change and account change; in-flight not labeled rolled back", async () => {
    let release: () => void = () => {};
    up.mockImplementation((_s, file) => new Promise((res) => { release = () => res(rec(file)); }));
    const m = mount(1);
    pick([f("a.pdf"), f("b.pdf")]);
    await waitFor(() => expect(status("a.pdf")).toBe("uploading"));
    m.rerenderScout(2);
    expect(screen.queryByTestId("resume-batch-results")).toBeNull();
    await act(async () => release());
    await new Promise((r) => setTimeout(r, 20));
    expect(up).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).not.toMatch(/rolled back/i);

    pick([f("c.pdf"), f("d.pdf")]);
    await waitFor(() => expect(status("c.pdf")).toBe("uploading"));
    await act(async () => setSession({ token: tok("u2"), email: "b@x.com", isAdmin: false }));
    expect(screen.queryByTestId("resume-batch-results")).toBeNull();
    await act(async () => release());
    await new Promise((r) => setTimeout(r, 20));
    expect(up).toHaveBeenCalledTimes(2);
  });

  it("passes an AbortSignal and aborts it on owner change during encoding; old names never shown to new owner", async () => {
    let sig: AbortSignal | undefined;
    up.mockImplementation(((_s: number, file: File, _c: unknown, o?: { signal: AbortSignal }) => {
      sig = o?.signal;
      return new Promise((_res, rej) => o?.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
    }) as any);
    mount(1);
    pick([f("old-secret.pdf"), f("old2.pdf")]);
    await waitFor(() => expect(status("old-secret.pdf")).toBe("uploading"));
    expect(sig?.aborted).toBe(false);
    await act(async () => setSession({ token: tok("u2"), email: "b@x.com", isAdmin: false }));
    expect(sig?.aborted).toBe(true);
    expect(document.body.textContent).not.toContain("old-secret.pdf");
    expect(document.body.textContent).not.toContain("old2.pdf");
    await new Promise((r) => setTimeout(r, 20));
    expect(up).toHaveBeenCalledTimes(1);
  });

  it("stop aborts in-flight work, skips the rest, and warns instead of claiming rollback", async () => {
    up.mockImplementation(((_s: number, _f: File, _c: unknown, o?: { signal: AbortSignal }) =>
      new Promise((_res, rej) => o?.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))))) as any);
    mount();
    pick([f("a.pdf"), f("b.pdf")]);
    await waitFor(() => expect(status("a.pdf")).toBe("uploading"));
    fireEvent.click(screen.getByTestId("button-stop-batch"));
    await waitFor(() => expect(status("a.pdf")).toBe("failed"));
    expect(status("b.pdf")).toBe("skipped");
    expect(screen.getByTestId("batch-item-a.pdf").textContent).toMatch(/may have been saved/);
    expect(document.body.textContent).not.toMatch(/rolled back/i);
    expect(up).toHaveBeenCalledTimes(1);
  });

  it("uncertain failure refreshes saved lists and warns about manual retry", async () => {
    up.mockRejectedValue(new Error("network down"));
    const { spy } = mount();
    pick([f("a.pdf")]);
    await waitFor(() => expect(status("a.pdf")).toBe("failed"));
    expect(screen.getByTestId("batch-item-a.pdf").textContent).toMatch(/may already have been saved/);
    expect(spy.mock.calls.some((c) => (c[0] as any).queryKey[0] === "scout-resumes")).toBe(true);
  });
});
