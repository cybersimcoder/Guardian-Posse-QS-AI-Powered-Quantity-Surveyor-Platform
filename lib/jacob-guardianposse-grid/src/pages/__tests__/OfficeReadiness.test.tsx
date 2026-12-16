import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import OfficeReadiness, { defaultOfficeProfile, officeCapacity } from "../OfficeReadiness";

vi.mock("@clerk/react", () => ({
  useAuth: (() => {
    const getToken = async () => "test-clerk-token";
    return () => ({ getToken });
  })(),
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("office readiness", () => {
  it("calculates only when operator estimates exist, and floors gaps at zero", () => {
    expect(officeCapacity(defaultOfficeProfile)).toEqual({ apCapacity: null, apGap: null, dhcpGap: null });
    expect(officeCapacity({ ...defaultOfficeProfile, accessPointCount: 2, estimatedClientsPerAp: 21, dhcpPoolSize: 38 }))
      .toEqual({ apCapacity: 42, apGap: 8, dhcpGap: 12 });
    expect(officeCapacity({ ...defaultOfficeProfile, accessPointCount: 4, estimatedClientsPerAp: 19, dhcpPoolSize: 70 }))
      .toEqual({ apCapacity: 76, apGap: 0, dhcpGap: 0 });
  });

  it("strips the server homeId across load, edit, save, edit, and save", async () => {
    let stored = { ...defaultOfficeProfile, routerModel: "Existing Edge Router" };
    const fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
      if (_url.endsWith("hns/office-homes")) return { ok: true, json: async () => ({ ok: true, homeIds: ["HOME-OFFICE-7"] }) };
      if (_url.endsWith("/pi")) return { ok: true, json: async () => ({ ok: true, pi: null, candidates: [] }) };
      if (init?.method === "PUT") stored = JSON.parse(init.body as string);
      return { ok: true, json: async () => ({ ok: true, office: { ...stored, homeId: "HOME-OFFICE-7" } }) };
    });
    vi.stubGlobal("fetch", fetcher);
    const view = render(<OfficeReadiness />);
    expect(await screen.findByTestId("list-owned-home-ids")).toHaveProperty("textContent", expect.stringContaining("HOME-OFFICE-7"));
    fireEvent.change(screen.getByTestId("input-office-home-id"), { target: { value: "HOME-OFFICE-7" } });
    fireEvent.click(screen.getByTestId("button-load-office"));
    await screen.findByDisplayValue("Existing Edge Router");
    fireEvent.change(screen.getByTestId("input-office-accessPointCount"), { target: { value: "2" } });
    fireEvent.change(screen.getByTestId("input-office-estimatedClientsPerAp"), { target: { value: "21" } });
    fireEvent.change(screen.getByTestId("input-office-dhcpPoolSize"), { target: { value: "38" } });
    fireEvent.change(screen.getByTestId("select-office-wifiSecurity"), { target: { value: "wpa3-enterprise" } });
    expect(screen.getByTestId("text-office-ap-gap").textContent).toContain("8 shortfall");
    fireEvent.click(screen.getByTestId("button-save-office"));
    await waitFor(() => expect(fetcher).toHaveBeenCalledWith(expect.stringContaining("hns/office/HOME-OFFICE-7"), expect.objectContaining({
       method: "PUT", credentials: "include", headers: expect.objectContaining({ Authorization: "Bearer test-clerk-token" }), body: expect.stringContaining('"dhcpPoolSize":38'),
    })));
    await screen.findByText("Office planning estimates saved. No network equipment was changed.");
    expect(stored.wifiSecurity).toBe("wpa3-enterprise");
    expect(stored).not.toHaveProperty("homeId");
    fireEvent.change(screen.getByTestId("input-office-apModel"), { target: { value: "Office AP v2" } });
    fireEvent.click(screen.getByTestId("button-save-office"));
    await waitFor(() => expect(fetcher.mock.calls.filter(([, init]) => init?.method === "PUT")).toHaveLength(2));
    await waitFor(() => expect(stored.apModel).toBe("Office AP v2"));
    expect(stored).not.toHaveProperty("homeId");
    const putBodies = fetcher.mock.calls
      .filter(([, init]) => init?.method === "PUT")
      .map(([, init]) => JSON.parse(init?.body as string));
    expect(putBodies).toHaveLength(2);
    expect(putBodies.every(body => !Object.prototype.hasOwnProperty.call(body, "homeId"))).toBe(true);
    view.unmount();
    render(<OfficeReadiness />);
    fireEvent.change(screen.getByTestId("input-office-home-id"), { target: { value: "HOME-OFFICE-7" } });
    fireEvent.click(screen.getByTestId("button-load-office"));
    await screen.findByDisplayValue("Existing Edge Router");
    expect(screen.getByTestId("input-office-dhcpPoolSize")).toHaveProperty("value", "38");
  });

  it("shows an owner authorization error and does not expose an edit form", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 403, json: async () => ({ ok: false, error: "Not authorized for this Home ID" }) })));
    render(<OfficeReadiness />);
    fireEvent.change(screen.getByTestId("input-office-home-id"), { target: { value: "OTHER-HOME" } });
    fireEvent.click(screen.getByTestId("button-load-office"));
    expect((await screen.findByRole("alert")).textContent).toContain("Not authorized");
    expect(screen.queryByTestId("button-save-office")).toBeNull();
  });
});