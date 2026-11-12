import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  ALL_STAGES,
  GovernanceFlowModal,
} from "../GovernanceFlowModal";

vi.mock("framer-motion", () => {
  const React = require("react");
  return {
    motion: new Proxy(
      {},
      {
        get: (_target: object, tag: string) =>
          React.forwardRef(
            (
              {
                children,
                initial: _initial,
                animate: _animate,
                exit: _exit,
                transition: _transition,
                ...rest
              }: any,
              ref: any,
            ) => React.createElement(tag, { ...rest, ref }, children),
          ),
      },
    ),
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});

const STEP_IDS = [
  "input",
  "pcm",
  "vg-a",
  "vg-b",
  "governer",
  "spiderclaw",
  "pi-mesh",
  "evidence",
  "compliance",
  "legal",
  "seal",
] as const;

const RECEIPT_IDS = [
  "INPUT-CR",
  "NFSC-CR",
  "VGA-CR",
  "VGB-CR",
  "GGAV-CR",
  "SC2VG-CR",
  "PCTHB-CR",
  "EVCC-CR",
  "OICDB-CR",
  "SLNB-CR",
  "CRTA-CR",
] as const;

function proofResponse(
  status: "completed" | "degraded" | "failed" = "completed",
) {
  const degraded = status === "degraded";
  const failed = status === "failed";
  return {
    contract: "GP-GOVERNANCE-RUN-v1",
    runId: "run-local-proof-001",
    subject: "DOE facility governance demonstration",
    operation: "governed-decision",
    mode: degraded ? "offline" : "online",
    status,
    startedAt: "2026-08-26T12:00:00.000Z",
    finishedAt: "2026-08-26T12:00:01.000Z",
    steps: STEP_IDS.map((id, index) => {
      const queued = degraded && (id === "spiderclaw" || id === "pi-mesh");
      const stepFailed = failed && id === "seal";
      return {
        index,
        id,
        receiptId: RECEIPT_IDS[index],
        capability: `local.test.${id}`,
        status: queued ? "queued" : stepFailed ? "failed" : "passed",
        inputHash: `${index}`.padStart(64, "1"),
        outputHash: `${index}`.padStart(64, "2"),
        predecessorHash: `${index}`.padStart(64, "3"),
        auditId: 100 + index,
        result: { exercised: true },
        failureReason: queued
          ? "relay unavailable; queued for replay"
          : stepFailed
            ? "terminal verification failed"
            : null,
        replay: queued
          ? {
              capability: "relay.replay",
              runId: "run-local-proof-001",
              reason: "relay unavailable",
            }
          : null,
      };
    }),
    relay: {
      available: !degraded,
      status: degraded ? "queued" : "available",
      replayable: degraded,
    },
    terminal: {
      sealed: !failed,
      candidateHash: "a".repeat(64),
      verification: {
        valid: !failed,
        count: 11,
        brokenAt: failed ? 10 : -1,
        reason: failed
          ? "terminal verification failed"
          : "chain intact — all links authenticated",
        truncated: false,
      },
      failureReason: failed ? "terminal verification failed" : null,
    },
  };
}

function ModalHarness({ initialOpen = true, autoStart = false }: { initialOpen?: boolean; autoStart?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <>
      <button data-testid="toggle-open" onClick={() => setOpen(true)}>
        Open
      </button>
      <GovernanceFlowModal open={open} onClose={() => setOpen(false)} autoStart={autoStart} />
    </>
  );
}

function jsonFetch(body: unknown, ok = true) {
  return vi.fn().mockResolvedValue({
    ok,
    status: ok ? 200 : 422,
    json: async () => body,
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", jsonFetch(proofResponse()));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GovernanceFlowModal — offline proof contract", () => {
  it.each([401, 403, 503])("stops auto-start after HTTP %s without inventing a failed Raw Input receipt", async status => {
    const fetcher = vi.fn().mockResolvedValueOnce({
      ok: false, status,
      json: async () => ({ error: status === 503 ? "Required local dependency unavailable" : "Authentication required" }),
    }).mockImplementation(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetcher);
    render(<ModalHarness autoStart />);
    await screen.findByRole("alert");
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 40)); });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(screen.getByText("NO RECEIPT")).toBeTruthy();
    expect(screen.queryByText("FAILED")).toBeNull();
    expect(screen.queryByText("Waiting for the backend-issued operational receipt.")).toBeNull();
    expect(screen.getByText(/The simulator has stopped; it will not retry automatically/)).toBeTruthy();
    if (status === 401) {
      expect(screen.getByText("Sign in required")).toBeTruthy();
      expect(screen.getByRole("link", { name: "Sign in to run governance proof" }).getAttribute("href")).toContain("/sign-in?");
    } else if (status === 403) expect(screen.getByText("Access not granted")).toBeTruthy();
  });
  it("does not repeatedly submit after a transport failure with unknown execution state", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(Error("Network unavailable"))
      .mockImplementation(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetcher);
    render(<ModalHarness autoStart />);
    await screen.findByRole("alert");
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 40)); });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(screen.getByText("NO RECEIPT")).toBeTruthy();
    expect(screen.queryByText("FAILED")).toBeNull();
  });
  it("keeps the 3 demonstration install stages and 11 operational receipt IDs", () => {
    expect(ALL_STAGES).toHaveLength(14);
    expect(ALL_STAGES.filter(stage => stage.phase === 0)).toHaveLength(3);
    expect(ALL_STAGES.filter(stage => stage.phase === 1)).toHaveLength(11);
    expect(
      ALL_STAGES.filter(stage => stage.phase === 1).map(stage => stage.receipt),
    ).toEqual(RECEIPT_IDS);
  });

  it("labels the install controls as demo references before execution", () => {
    render(<ModalHarness />);
    expect(screen.getByText(/Governance Flow — Offline Proof/i)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Run Offline Proof/i }),
    ).toBeTruthy();
    expect(screen.getByText(/installation controls remain visible as demonstration references/i)).toBeTruthy();
  });

  it("stacks receipts below the chain until the extra-wide desktop breakpoint", () => {
    render(<ModalHarness />);

    const body = screen.getByTestId("governance-flow-body");
    const stages = screen.getByTestId("governance-flow-stages");
    const receipts = screen.getByTestId("governance-flow-receipts");

    expect(body.className).toContain("xl:flex-row");
    expect(body.className).not.toContain("lg:flex-row");
    expect(stages.className).toContain("min-w-0");
    expect(receipts.className).toContain("w-full");
    expect(receipts.className).toContain("h-[42vh]");
    expect(receipts.className).toContain("xl:w-88");
    expect(receipts.className).toContain("xl:border-l");
  });

  it("POSTs the real local governance-run contract", async () => {
    render(<ModalHarness />);
    fireEvent.click(
      screen.getByRole("button", { name: /Run Offline Proof/i }),
    );

    expect(screen.getByText(/Executing local contract/i)).toBeTruthy();
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/gpcr/governance-run"),
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: expect.stringContaining("DOE facility governance demonstration"),
      }),
    );
  });

  it("shows PROVEN for a completed backend run with a valid terminal seal", async () => {
    render(<ModalHarness />);
    fireEvent.click(
      screen.getByRole("button", { name: /Run Offline Proof/i }),
    );

    expect(await screen.findByText("PROVEN · terminal verification")).toBeTruthy();
    expect(screen.getByText("Terminal seal — PROVEN")).toBeTruthy();
    expect(screen.getAllByText(/input · 1111/i)).toHaveLength(11);
    expect(screen.getAllByText(/predecessor · 3333/i)).toHaveLength(11);
    expect(screen.getAllByText(/output · 2222/i)).toHaveLength(11);
  });

  it("shows a verified local CRTA proof while relay work remains queued", async () => {
    vi.stubGlobal("fetch", jsonFetch(proofResponse("degraded")));
    render(<ModalHarness />);
    fireEvent.click(
      screen.getByRole("button", { name: /Run Offline Proof/i }),
    );

    expect(await screen.findByText("LOCAL CRTA PROVEN · relay queued")).toBeTruthy();
    expect(screen.getByText("Terminal seal — LOCAL PROOF VERIFIED")).toBeTruthy();
    expect(screen.getAllByText(/QUEUED \/ REPLAYABLE/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/relay unavailable; queued for replay/i).length).toBeGreaterThan(0);
  });

  it("distinguishes passed step receipts from failed run finalization", async () => {
    const proof = proofResponse();
    proof.status = "failed";
    proof.terminal.failureReason = "run finalization persistence failed";
    vi.stubGlobal("fetch", jsonFetch(proof, false));
    render(<ModalHarness />);
    fireEvent.click(
      screen.getByRole("button", { name: /Run Offline Proof/i }),
    );

    expect(await screen.findByText("FAILED · run finalization")).toBeTruthy();
    expect(screen.getByText(/11 \/ 11 step receipts recorded · all step checks passed/i)).toBeTruthy();
    expect(screen.getByText(/Run failure · run finalization persistence failed/i)).toBeTruthy();
    expect(screen.queryByText("PROVEN · terminal verification")).toBeNull();
  });

  it("aborts the in-flight backend request when closed", async () => {
    let observedSignal: AbortSignal | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        observedSignal = init?.signal as AbortSignal;
        return new Promise((_resolve, reject) => {
          observedSignal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        });
      }),
    );
    render(<ModalHarness />);
    fireEvent.click(
      screen.getByRole("button", { name: /Run Offline Proof/i }),
    );
    expect(observedSignal?.aborted).toBe(false);

    const iconButtons = screen.getAllByRole("button", { name: "" });
    fireEvent.click(iconButtons[0]!);

    await waitFor(() => expect(observedSignal?.aborted).toBe(true));
    expect(screen.queryByText(/Governance Flow — Offline Proof/i)).toBeNull();
  });
});