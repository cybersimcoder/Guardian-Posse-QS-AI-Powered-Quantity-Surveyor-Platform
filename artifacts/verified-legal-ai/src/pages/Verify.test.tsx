// ─── Verify page — the verifier-integrity honesty UI ────────────────────────
//
// When the canonical verifier-hashes surface cannot be confirmed, the /verify
// page must NOT silently render an empty state or a bare error. It must show an
// explicit "treat the bundled verifier as unverified" warning, the underlying
// reason, AND a direct-URL fallback so an auditor can fetch the JSON by hand
// (e.g. when CORS blocks the page's own fetch). On success it must render the
// canonical hash rows. This test renders the real component against a mocked
// api layer to pin both states.

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import type { VerifierHashes } from "@/lib/api";

// Stub the page chrome so the test does not pull in wouter/Clerk wiring.
vi.mock("@/components/Header", () => ({
  default: () => <header data-testid="mock-header" />,
}));
vi.mock("@/components/Footer", () => ({
  default: () => <footer data-testid="mock-footer" />,
}));

// Control the api layer the page depends on. vi.mock factories are hoisted
// above module-level consts, so the shared handles must be created via
// vi.hoisted to be available inside the factory.
const { fetchVerifierHashes, VERIFIER_HASHES_URL } = vi.hoisted(() => ({
  fetchVerifierHashes: vi.fn(),
  VERIFIER_HASHES_URL: "https://example.test/api/legal-verify/verifier-hashes",
}));
vi.mock("@/lib/api", () => ({
  fetchVerifierHashes: () => fetchVerifierHashes(),
  VERIFIER_HASHES_URL,
}));

// Import AFTER the mocks are registered so the page binds to them.
import Verify from "@/pages/Verify";

const VALID_PAYLOAD: VerifierHashes = {
  format: "verified-legal-ai/verifier-hashes",
  formatVersion: "1",
  algorithm: "sha256",
  note: "Canonical hashes of the shipped offline verifiers.",
  verifiers: [
    { file: "verify-bundle.html", sha256: "a".repeat(64), bytes: 12_345 },
    { file: "verify-bundle.mjs", sha256: "b".repeat(64), bytes: 6_789 },
  ],
};

afterEach(() => {
  cleanup();
});

describe("Verify page — failure state warns the verifier cannot be confirmed", () => {
  it("renders the explicit unverified warning, the reason, and the direct JSON fallback link", async () => {
    fetchVerifierHashes.mockRejectedValue(
      new Error("Could not reach the canonical verifier-hashes surface (network/connection failure)."),
    );

    render(<Verify />);

    // The honesty warning block appears. Assert against the whole block's text
    // (toHaveTextContent walks children, so inline <strong> emphasis is included).
    const errorBlock = await screen.findByTestId("text-error");
    expect(errorBlock).toHaveTextContent(
      /treat the bundled verifier as unverified/i,
    );
    // The "don't trust a PASS" guidance is present.
    expect(errorBlock).toHaveTextContent(
      /do not trust a PASS from the offline verifier/i,
    );
    // The underlying reason is surfaced verbatim.
    expect(errorBlock).toHaveTextContent(
      /Reason:.*could not reach the canonical verifier-hashes surface/i,
    );

    // The direct-URL fallback link points at the canonical JSON endpoint.
    const fallback = screen.getByTestId("link-hashes-json-fallback");
    expect(fallback).toHaveAttribute("href", VERIFIER_HASHES_URL);
    expect(fallback).toHaveTextContent(VERIFIER_HASHES_URL);

    // And it must NOT render the success rows.
    expect(screen.queryByTestId("row-hash-verify-bundle.html")).toBeNull();
  });
});

describe("Verify page — success state renders the canonical hash rows", () => {
  it("renders one row per verifier with its sha256 and no error block", async () => {
    fetchVerifierHashes.mockResolvedValue(VALID_PAYLOAD);

    render(<Verify />);

    // A row per shipped verifier, each showing its canonical sha256.
    await screen.findByTestId("row-hash-verify-bundle.html");
    expect(
      screen.getByTestId("text-sha256-verify-bundle.html"),
    ).toHaveTextContent("a".repeat(64));
    expect(screen.getByTestId("row-hash-verify-bundle.mjs")).toBeInTheDocument();
    expect(
      screen.getByTestId("text-sha256-verify-bundle.mjs"),
    ).toHaveTextContent("b".repeat(64));

    // The machine-readable JSON link is present and correct.
    expect(screen.getByTestId("link-hashes-json")).toHaveAttribute(
      "href",
      VERIFIER_HASHES_URL,
    );

    // No error/warning block on the happy path.
    await waitFor(() => {
      expect(screen.queryByTestId("text-error")).toBeNull();
    });
  });
});
