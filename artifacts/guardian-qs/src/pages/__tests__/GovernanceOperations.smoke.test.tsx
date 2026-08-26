import { render } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import GovernanceOperations from "../GovernanceOperations";

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href} data-testid={`link-${href.replace(/\//g, "")}`}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/ClusterAdminReport", () => ({
  ClusterAdminReport: () => <div data-testid="cluster-admin-report" />,
}));

describe("GovernanceOperations Smoke Test", () => {
  it("renders the Governance Operations center without crashing", () => {
    const { getByText, getByTestId, getAllByTestId } = render(<GovernanceOperations />);
    
    // Header check
    expect(getByText("Governance Operations Center")).toBeTruthy();
    
    // Prerequisites text check
    expect(getByText(/Installation and build checks serve strictly as operational evidence/i)).toBeTruthy();
    expect(getByText("Reviewable Agent Actions")).toBeTruthy();
    expect(getByText(/Payloads are represented by hashes/i)).toBeTruthy();

    // Verify all steps are rendered
    expect(getByText("1. Prepare & Install")).toBeTruthy();
    expect(getByText("2. Configure Local Agents")).toBeTruthy();
    expect(getByText("3. Establish Governance Logging")).toBeTruthy();
    expect(getByText("4. Verify Evidence")).toBeTruthy();
    expect(getByText("5. Monitor Posture")).toBeTruthy();
    expect(getByText("6. Maintain Regulatory Knowledge")).toBeTruthy();

    // Specific links check (sample)
    expect(getByTestId("link-sdk-console")).toBeTruthy();
    expect(getByTestId("link-spiderclaw-offline-ops")).toBeTruthy();
    expect(getByTestId("link-log-agg")).toBeTruthy();
    expect(getByTestId("link-evidence-packages")).toBeTruthy();
    expect(getByTestId("link-cpm-dashboard")).toBeTruthy();
    expect(getByTestId("link-reg-assist")).toBeTruthy();
  });
});

