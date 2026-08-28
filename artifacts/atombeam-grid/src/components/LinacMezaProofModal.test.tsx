import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import LinacMezaProofModal from "./LinacMezaProofModal";

const response = {
  runId: "11111111-1111-4111-8111-111111111111",
  createdAt: "2026-08-28T12:00:00.000Z",
  honesty: "Synthetic host-process execution only.",
  evidence: { retrievalPath: "/gp-rtos/meza-26-29/evidence/run" },
  result: {
    mode: "lossless",
    frameCount: 24,
    exactFrameRecovery: true,
    codebookDigest: "a".repeat(64),
    recordHash: "b".repeat(64),
    stages: {
      "GP-MEZA-26": {
        decision: "ACCEPTED",
        receipt: { eventHash: "1".repeat(64) },
        detail: {
          windowCount: 6,
          acceptedWindows: [0, 1, 2, 3, 4, 5],
          rejectedWindows: [],
          reasons: [],
          exactFrameRecovery: true,
        },
      },
      "GP-MEZA-27": {
        decision: "ACCEPTED",
        receipt: { eventHash: "2".repeat(64) },
        detail: {
          latencyBudgetMs: 8,
          observedLatencyMs: 2.4,
          measurementBasis: "deterministic-host-simulation",
          gapIndexes: [10, 11],
          selectedKeyframe: 8,
          dependencyWindow: [8, 9, 10, 11],
          continuityRestored: true,
          reason: null,
        },
      },
      "GP-MEZA-28": {
        decision: "ACCEPTED",
        receipt: { eventHash: "3".repeat(64) },
        detail: {
          complete: true,
          deferredIndexes: [],
          degradedIndexes: [],
          estimatedMemoryBytes: 4096,
          quality: "BYTE_EXACT",
          resourceCeiling: { maxWorkItems: 24, maxMemoryBytes: 262144 },
        },
      },
      "GP-MEZA-29": {
        decision: "ACCEPTED",
        receipt: { eventHash: "4".repeat(64) },
        detail: {
          unresolvedPaths: ["cybersecurity-posture-not-established-by-video-proof"],
          securityLink: null,
        },
      },
    },
  },
} as const;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Linac MEZA proof modal", () => {
  it("does not start without a machine API key", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<LinacMezaProofModal open onClose={vi.fn()} />);
    fireEvent.submit(screen.getByText("Execute Verification").closest("form")!);
    expect(await screen.findByText("Machine API Key is required.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the bounded request and renders the four technical decisions", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => response,
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<LinacMezaProofModal open onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Machine API Key"), {
      target: { value: "current-session-only" },
    });
    fireEvent.click(screen.getByText("Execute Verification"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toContain("gp-rtos/meza-26-29/proof");
    expect(init.headers["x-api-key"]).toBe("current-session-only");
    expect(init.credentials).toBe("include");
    expect(JSON.parse(init.body)).toMatchObject({
      mode: "lossless",
      frameCount: 24,
      gapIndexes: [10, 11],
      maxWorkItems: 24,
    });
    expect(await screen.findByText("Frame-Window Integrity")).toBeTruthy();
    expect(screen.getByText("Outcome Graph Compilation")).toBeTruthy();
    expect(screen.getByText(/no cybersecurity finding inferred/i)).toBeTruthy();
    expect(screen.getAllByText("ACCEPTED")).toHaveLength(4);
  });
});