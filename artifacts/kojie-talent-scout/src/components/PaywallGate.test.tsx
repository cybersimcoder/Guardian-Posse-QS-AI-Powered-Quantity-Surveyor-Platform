import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { PaywallGate } from "./PaywallGate";

const clerk = vi.hoisted(() => ({ session: { getToken: async () => null } }));
vi.mock("@clerk/react", () => ({
  useSession: () => ({ isLoaded: true, session: clerk.session }),
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("workspace access verification", () => {
  it("does not grant access when the access service fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    render(<PaywallGate productKey="talent-scout"><div>Private workspace</div></PaywallGate>);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Could not verify workspace access"));
    expect(screen.queryByText("Private workspace")).toBeNull();
    expect(screen.getByRole("button", { name: "Retry access check" })).toBeTruthy();
  });
});