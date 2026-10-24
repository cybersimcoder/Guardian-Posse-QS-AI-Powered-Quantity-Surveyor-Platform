import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("@/lib/authContext", () => ({ useAuth: () => ({ authSource: "platform" }) }));
vi.mock("@/components/LocalHubFleetView", () => ({
  LocalHubFleetView: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

import PiTelemetry from "../PiTelemetry";

afterEach(cleanup);
describe("Pi telemetry local-Hub Grid handoff", () => {
  it("keeps the platform-owned fleet view and renders both Grid destinations", () => {
    render(<PiTelemetry />);
    expect(screen.getByRole("heading", { name: "Live Pi Health" })).toBeTruthy();
    expect(screen.getByTestId("grid-pi-bridge-grid-fleet").getAttribute("href"))
      .toMatch(/\/guardianposse-grid\/pi-fleet$/);
    expect(screen.getByTestId("grid-pi-bridge-grid-installer").getAttribute("href"))
      .toMatch(/\/guardianposse-grid\/installer-pi$/);
  });
});
