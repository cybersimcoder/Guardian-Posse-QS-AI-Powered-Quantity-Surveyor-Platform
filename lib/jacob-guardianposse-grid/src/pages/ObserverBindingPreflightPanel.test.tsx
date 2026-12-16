// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, act } from "@testing-library/react";

const check = vi.fn();
vi.mock("@workspace/api-client-react", () => ({ checkObserverBindingPreflight: (...a: unknown[]) => check(...a) }));
const flag = vi.hoisted(() => ({ local: false }));
vi.mock("../lib/api", () => ({ get LOCAL_HUB_MODE() { return flag.local; } }));

import { ObserverBindingPreflightPanel } from "./ObserverBindingPreflightPanel";

const FP = "a".repeat(64);
const RESULT = {
  schema: "gp-observer-live-preflight-v1", stage: "LIVE_METADATA_PREFLIGHT", checkedAt: "2025-01-01T00:00:00.000Z",
  sourceNodeId: "pi1", sourceState: "OWNER_SCOPED_METADATA_MATCH", operationalStatus: "NOT_QUALIFIED", admission: "BLOCKED",
  mutationsPerformed: false, underlyingReceiptVerification: "NOT_PERFORMED",
  checks: [{ id: "receipt", status: "NOT_IMPLEMENTED", detail: "not done" }],
};

function setup(props: Partial<React.ComponentProps<typeof ObserverBindingPreflightPanel>> = {}) {
  const getToken = props.getToken ?? vi.fn().mockResolvedValue("tok");
  const p = { getToken, ownerSubject: "u1", enabled: true, ...props };
  const r = render(<ObserverBindingPreflightPanel {...p} />);
  return { ...r, p };
}
function fill(node = "pi1", fp = FP) {
  fireEvent.change(screen.getByLabelText("Source node ID"), { target: { value: node } });
  fireEvent.change(screen.getByLabelText("Expected SPKI SHA-256"), { target: { value: fp } });
}
const submit = () => fireEvent.click(screen.getByRole("button", { name: /run metadata preflight/i }));

beforeEach(() => { check.mockReset(); flag.local = false; });
afterEach(cleanup);

describe("ObserverBindingPreflightPanel", () => {
  it("validates input and makes no call", () => {
    setup(); fill("x", "ABC"); submit();
    expect(check).not.toHaveBeenCalled();
    expect(screen.getAllByRole("alert").length).toBe(2);
  });

  it("sends only the two inputs with token and credentials; shows blocked result", async () => {
    check.mockResolvedValue(RESULT);
    setup(); fill(); submit();
    await screen.findByTestId("obp-result");
    expect(check).toHaveBeenCalledWith({ sourceNodeId: "pi1", expectedSpkiSha256: FP },
      expect.objectContaining({ credentials: "include", headers: { Authorization: "Bearer tok" } }));
    expect(screen.getByText("BLOCKED")).toBeTruthy();
    expect(screen.getByText("NOT_QUALIFIED")).toBeTruthy();
    expect(screen.getByText(/not ownership, possession or activation/i)).toBeTruthy();
  });

  it("does not call when token is null", async () => {
    setup({ getToken: vi.fn().mockResolvedValue(null) }); fill(); submit();
    await screen.findByTestId("obp-denied");
    expect(check).not.toHaveBeenCalled();
  });

  it("shows denied for 401 and generic error without leaking body", async () => {
    check.mockRejectedValueOnce({ status: 401 });
    setup(); fill(); submit();
    await screen.findByTestId("obp-denied");
    check.mockRejectedValueOnce(new Error("SECRET-BODY"));
    submit();
    await screen.findByTestId("obp-error");
    expect(document.body.textContent).not.toContain("SECRET-BODY");
  });

  it("suppresses late response after input edit", async () => {
    let res: (v: unknown) => void = () => {};
    check.mockReturnValue(new Promise((r) => { res = r; }));
    setup(); fill(); submit();
    await waitFor(() => expect(check).toHaveBeenCalled());
    fireEvent.change(screen.getByLabelText("Source node ID"), { target: { value: "pi2" } });
    await act(async () => { res(RESULT); });
    expect(screen.queryByTestId("obp-result")).toBeNull();
  });

  it("suppresses late response after owner change and sign-out", async () => {
    let res: (v: unknown) => void = () => {};
    check.mockReturnValue(new Promise((r) => { res = r; }));
    const { rerender, p } = setup(); fill(); submit();
    await waitFor(() => expect(check).toHaveBeenCalled());
    rerender(<ObserverBindingPreflightPanel {...p} ownerSubject="u2" />);
    await act(async () => { res(RESULT); });
    expect(screen.queryByTestId("obp-result")).toBeNull();
    expect((screen.getByLabelText("Source node ID") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Expected SPKI SHA-256") as HTMLInputElement).value).toBe("");

    check.mockResolvedValueOnce(RESULT);
    fill();
    submit();
    await screen.findByTestId("obp-result");
    rerender(<ObserverBindingPreflightPanel {...p} ownerSubject={null} enabled={false} />);
    expect(screen.queryByTestId("obp-result")).toBeNull();
    expect((screen.getByLabelText("Expected SPKI SHA-256") as HTMLInputElement).value).toBe("");
  });

  it("suppresses late token acquisition after owner change", async () => {
    let tok: (v: string) => void = () => {};
    const getToken = vi.fn().mockReturnValue(new Promise<string>((r) => { tok = r; }));
    const { rerender, p } = setup({ getToken }); fill(); submit();
    rerender(<ObserverBindingPreflightPanel {...p} ownerSubject="u2" />);
    await act(async () => { tok("late"); });
    expect(check).not.toHaveBeenCalled();
  });

  it("refuses in local Hub mode", () => {
    flag.local = true;
    setup();
    expect(screen.getByTestId("obp-local-hub")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(check).not.toHaveBeenCalled();
  });
});
