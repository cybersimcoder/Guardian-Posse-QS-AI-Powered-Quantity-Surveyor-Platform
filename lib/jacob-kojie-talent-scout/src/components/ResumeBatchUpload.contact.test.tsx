// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, cleanup, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ResumeBatchUpload } from "./ResumeBatchUpload";
import { uploadScoutResume } from "@/lib/api";
import { setSession, clearSession } from "@/lib/auth";

vi.mock("@/lib/api", () => ({ uploadScoutResume: vi.fn() }));
const up = vi.mocked(uploadScoutResume);
const tok = `h.${btoa(JSON.stringify({ id: "u1" }))}.s`;
beforeEach(() => { up.mockReset(); setSession({ token: tok, email: "a@x.com", isAdmin: false }); });
afterEach(() => { cleanup(); clearSession(); });
const pick = (files: File[]) => fireEvent.change(screen.getByTestId("input-resume-files"), { target: { files } });

describe("ResumeBatchUpload standalone contact", () => {
  it("sends null scout with the explicit contactId and invalidates career", async () => {
    up.mockResolvedValue({ resume: { id: 1, fitScore: null, parsed: null }, contactId: 4 } as any);
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, "invalidateQueries");
    render(<QueryClientProvider client={qc}><ResumeBatchUpload scoutId={null} contactId={4} /></QueryClientProvider>);
    pick([new File(["x"], "a.pdf")]);
    await waitFor(() => expect(up).toHaveBeenCalled());
    expect(up.mock.calls[0][0]).toBeNull();
    expect(up.mock.calls[0][2]).toBe(4);
    await waitFor(() => expect(spy.mock.calls.some((c) => (c[0] as any).queryKey[0] === "career")).toBe(true));
  });

  it("aborts and clears the queue when the selected contact changes", async () => {
    let sig: AbortSignal | undefined;
    up.mockImplementation(((_s: unknown, _f: File, _c: unknown, o?: { signal: AbortSignal }) => {
      sig = o?.signal;
      return new Promise((_r, rej) => o?.signal.addEventListener("abort", () => rej(Object.assign(new Error("x"), { name: "AbortError" }))));
    }) as any);
    const qc = new QueryClient();
    const ui = (c: number) => <QueryClientProvider client={qc}><ResumeBatchUpload scoutId={null} contactId={c} /></QueryClientProvider>;
    const r = render(ui(4));
    pick([new File(["x"], "one.pdf"), new File(["x"], "two.pdf")]);
    await waitFor(() => expect(up).toHaveBeenCalledTimes(1));
    await act(async () => r.rerender(ui(5)));
    expect(sig?.aborted).toBe(true);
    expect(document.body.textContent).not.toContain("one.pdf");
    await new Promise((x) => setTimeout(x, 20));
    expect(up).toHaveBeenCalledTimes(1);
  });
});
