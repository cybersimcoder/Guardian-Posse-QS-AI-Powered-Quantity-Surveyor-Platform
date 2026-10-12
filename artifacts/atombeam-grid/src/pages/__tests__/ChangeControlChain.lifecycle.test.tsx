import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import * as pcm from "@/lib/pcmChangeControl";
import ChangeControlChain from "../ChangeControlChain";

// Test the page's async work, not animation frames that have their own teardown.
vi.mock("framer-motion", async () => {
  const { createElement, Fragment } = await import("react");
  return {
    motion: {
      div: ({ children }: { children: React.ReactNode }) =>
        createElement("div", null, children),
    },
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      createElement(Fragment, null, children),
  };
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
});

async function finishAfterEnvironmentTeardown(finish: () => void) {
  // Reproduce the CI teardown boundary: React cannot use window after unmount.
  vi.stubGlobal("window", undefined);
  try {
    finish();
    await new Promise(resolve => setTimeout(resolve, 0));
  } finally {
    vi.unstubAllGlobals();
  }
}

describe("ChangeControlChain asynchronous lifecycle", () => {
  it("does not update React when key initialization finishes after unmount", async () => {
    const key = deferred<CryptoKey>();
    vi.spyOn(pcm, "initCcKey").mockReturnValue(key.promise);
    const mint = vi.spyOn(pcm, "mintCrqReceipt");
    const view = render(<ChangeControlChain />);
    view.unmount();

    await finishAfterEnvironmentTeardown(() => key.resolve({} as CryptoKey));
    expect(mint).not.toHaveBeenCalled();
  });

  it("does not publish or continue a scan that finishes after unmount", async () => {
    const key = deferred<CryptoKey>();
    const receipt = deferred<Awaited<ReturnType<typeof pcm.mintCrqReceipt>>>();
    vi.spyOn(pcm, "initCcKey").mockReturnValue(key.promise);
    const mint = vi.spyOn(pcm, "mintCrqReceipt").mockReturnValue(receipt.promise);
    const next = vi.spyOn(pcm, "mintAwpReceipt");
    const view = render(<ChangeControlChain />);

    await act(async () => {
      key.resolve({} as CryptoKey);
      await key.promise;
    });
    expect(mint).toHaveBeenCalledOnce();
    view.unmount();

    await finishAfterEnvironmentTeardown(() => receipt.resolve({
      tag: "a".repeat(64),
    } as Awaited<ReturnType<typeof pcm.mintCrqReceipt>>));
    expect(next).not.toHaveBeenCalled();
  });
});
