import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CustomerReleaseRoot from "../../components/CustomerReleaseRoot";
import { resolveCustomerReleaseConfig } from "../../lib/customer-release-config";
const { mounted } = vi.hoisted(() => ({ mounted: vi.fn() }));
vi.mock("../CustomerWorkspace", () => ({ default: (props: object) => {
  mounted(props); return <p>Mocked customer workspace only</p>;
} }));
const origin = "https://customer.example";
const key = `pk_live_${btoa("auth.customer.example$")}`;
const input = { PROD: true, VITE_GP_CUSTOMER_WORKSPACE: "1", VITE_GP_AUTH_MODE: "clerk",
  VITE_GP_CLERK_TRANSPORT: "direct", VITE_CLERK_PUBLISHABLE_KEY: key,
  VITE_GP_CUSTOMER_ORIGIN: origin };
afterEach(() => { cleanup(); mounted.mockClear(); });
describe("isolated customer root with mocked provider component", () => {
  it("renders only the customer component with accepted explicit settings", () => {
    render(<CustomerReleaseRoot input={input} origin={origin} />);
    expect(screen.getByText("Mocked customer workspace only")).toBeTruthy();
    expect(mounted).toHaveBeenCalledWith({ publishableKey: key, origin });
  });
  for (const [name, value] of [
    ["PROD", false], ["VITE_GP_CUSTOMER_WORKSPACE", undefined], ["VITE_GP_CUSTOMER_WORKSPACE", "0"],
    ["VITE_GP_AUTH_MODE", "local"], ["VITE_GP_CLERK_TRANSPORT", "managed"],
    ["VITE_CLERK_PROXY_URL", ""], ["VITE_GP_LOCAL_OPERATOR_ACCESS", "loopback"],
    ["VITE_CLERK_PUBLISHABLE_KEY", "pk_test_synthetic"],
    ["VITE_GP_CUSTOMER_ORIGIN", "http://customer.example"],
    ["VITE_GP_CUSTOMER_ORIGIN", "https://customer.example/path"],
  ] as const) it(`refuses ${name} conflict without mounting authentication`, () => {
    render(<CustomerReleaseRoot input={{ ...input, [name]: value }} origin={origin} />);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(mounted).not.toHaveBeenCalled();
  });
  it("does not rewrite configured authority for an alias/preview", () => {
    expect(resolveCustomerReleaseConfig(input, "https://preview.example")).toBeNull();
  });
  it("rejects a development-instance hostname disguised with a live prefix", () => {
    expect(resolveCustomerReleaseConfig({ ...input,
      VITE_CLERK_PUBLISHABLE_KEY: `pk_live_${btoa("synthetic.clerk.accounts.dev$")}` }, origin)).toBeNull();
  });
});
