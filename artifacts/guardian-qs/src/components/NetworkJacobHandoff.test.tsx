import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NetworkJacobHandoff } from "./NetworkJacobHandoff";

const session = vi.hoisted(() => ({ token: "fixture-token" }));
vi.mock("@/lib/api", () => ({
  getStoredToken: () => session.token,
  apiHeaders: () => ({ Authorization: `Bearer ${session.token}` }),
}));
const fixture = () => ({ handoffCode: "fixture-code", fingerprint: "f".repeat(64),
  payload: { handoffId: "fixture-id", workspaceScope: "a".repeat(64), expiresAt: new Date(Date.now() + 120000).toISOString(),
    summary: { source: "local-hub-retained-network-observation", verification: "retained-bytes-verified; source-unsigned" } } });
const response = (v: any) => new Response(JSON.stringify(v), { headers: { "Content-Type": "application/json" } });
afterEach(() => { cleanup(); session.token = "fixture-token"; vi.unstubAllGlobals(); });
const approve = () => {
  fireEvent.change(screen.getByLabelText("Jacob session public key"), { target: { value: "fixture-key" } });
  fireEvent.click(screen.getByLabelText(/I approve sharing/));
  fireEvent.click(screen.getByRole("button", { name: "Approve network report for Jacob" }));
};
describe("retained network handoff controls", () => {
  it("requires explicit consent, uses bearer-only local source and allows revocation", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(fixture())).mockResolvedValueOnce(response({ status: "revoked" }));
    vi.stubGlobal("fetch", fetcher);
    render(<NetworkJacobHandoff recordId="record-one" />);
    expect((screen.getByRole("button", { name: "Approve network report for Jacob" }) as HTMLButtonElement).disabled).toBe(true);
    approve();
    expect(await screen.findByLabelText("Exact network handoff code")).toHaveProperty("value", "fixture-code");
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toContain("/platform/network-nucleus/record-one/jacob");
    expect(init.credentials).toBe("omit");
    expect(JSON.parse(init.body)).toEqual({ approved: true, publicKey: "fixture-key" });
    expect(screen.getByText(/Prepared locally, not delivered/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Withdraw network-report consent" }));
    await screen.findByText(/Consent withdrawn/);
    expect(fetcher.mock.calls[1][0]).toContain("/jacob/fixture-id/revoke");
    expect(screen.queryByLabelText("Exact network handoff code")).toBeNull();
  });
  it("does not display a late approval from a previous account", async () => {
    let release!: (value: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise(resolve => { release = resolve; })));
    render(<NetworkJacobHandoff recordId="record-one" />);
    approve();
    await waitFor(() => expect(release).toBeTruthy());
    session.token = "different-account";
    release(response(fixture()));
    await waitFor(() => expect((screen.getByLabelText("Jacob session public key") as HTMLTextAreaElement).disabled).toBe(false));
    expect(screen.queryByLabelText("Exact network handoff code")).toBeNull();
  });
  it("never claims delivery after a failed handoff", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "stale" }), { status: 409 })));
    render(<NetworkJacobHandoff recordId="record-one" />);
    approve();
    await screen.findByText(/Handoff outcome unconfirmed/);
    expect(screen.queryByLabelText("Exact network handoff code")).toBeNull();
  });
});
