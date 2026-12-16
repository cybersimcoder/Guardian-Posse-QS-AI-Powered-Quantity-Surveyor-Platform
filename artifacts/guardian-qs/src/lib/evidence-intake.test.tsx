import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { EvidenceIntakeActions } from "@workspace/jacob-shell";

afterEach(cleanup);

it("keeps document, manual evidence and POA&M entry reachable from any module", () => {
  render(<EvidenceIntakeActions />);
  expect(screen.getByRole("link", { name: /CyberDocs upload/ }).getAttribute("href")).toBe("/cyber-doc-upload");
  expect(screen.getByRole("link", { name: /Manual evidence upload/ }).getAttribute("href"))
    .toBe("/ai-governance-evidence/cmmc-l2#manual-evidence");
  expect(screen.getByRole("link", { name: /Manual POA&M entry/ }).getAttribute("href"))
    .toBe("/ai-governance-evidence/nuclear-compliance?tab=pilots");
});
