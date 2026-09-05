import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import SovereignDogfoodingGate from "./SovereignDogfoodingGate";

const release = { release_id: "r1", package_id: "pkg", state: "TRAINING_APPROVED", status: "BLOCKED", artifact_digest: "a".repeat(64), manifest_digest: "b".repeat(64), drift_reason: "pack changed" };
vi.mock("wouter", () => ({ useLocation: () => ["/sovereign-dogfooding?release=r1", vi.fn()] }));
vi.mock("@/hooks/use-sovereign-dogfooding", () => ({
  useDogfoodReleases: () => ({ data: [release] }),
  useDogfoodRelease: () => ({ data: { release, status: "BLOCKED", reasons: ["PLATFORM review missing", "pack changed"], training: { pack_id: "p", pack_version: "1", content_digest: "c".repeat(64) }, reviews: ["BUILDER", "INSTALLER", "ADVERSARIAL", "EVIDENCE", "PRODUCT_BOUNDARY", "PLATFORM"].map(role => ({ role, approved: true, actor: `${role}@example.test` })) } }),
  downloadDogfoodEvidence: vi.fn(),
}));
describe("SovereignDogfoodingGate", () => {
  it("shows all independent roles, block reasons and hides export when blocked", () => {
    render(<SovereignDogfoodingGate />);
    expect(screen.getByText("TRAINING_APPROVED")).toBeTruthy();
    expect(screen.getByText(/PLATFORM review missing/)).toBeTruthy();
    for (const role of ["BUILDER", "INSTALLER", "ADVERSARIAL", "EVIDENCE", "PRODUCT_BOUNDARY", "PLATFORM"]) expect(screen.getByText(role)).toBeTruthy();
    expect(screen.queryByText(/Download signed customer-ready evidence/)).toBeNull();
  });
});