import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { NucleusFailureReports } from "./NucleusFailureReports";
import { localFailure } from "@/lib/nucleusFailureReports";

afterEach(cleanup);
it("renders unknown live measurements honestly and downloads metadata-only JSON", () => {
  const report = localFailure({
    attemptId: "12345678-1234-4234-8234-123456789abc", source: "native-host-telemetry",
    codec: "field", operation: "encode", stage: "transport", errorCode: "TRANSPORT_UNAVAILABLE",
    httpStatus: null, durationMs: 123, inputBytes: null, payloadBytes: null, inputSha256: null, payloadSha256: null,
  });
  const { container } = render(<NucleusFailureReports reports={[{ ...report, retention: "UNCONFIRMED" }]} loadError={null} />);
  expect(container.textContent).toContain("Input: UNMEASURED");
  expect(container.textContent).toContain("PCM acceptance: UNVERIFIED");
  expect(container.textContent).toContain("UNCONFIRMED");
  const link = screen.getByRole("link", { name: "Download failure report JSON", hidden: true });
  const downloaded = JSON.parse(decodeURIComponent(link.getAttribute("href")!.split(",").slice(1).join(",")));
  expect(downloaded.document.observation).toEqual(report.document.observation);
  expect(downloaded.document).not.toHaveProperty("data");
  expect(downloaded.document).not.toHaveProperty("token");
  expect(downloaded.document).not.toHaveProperty("ownerKey");
});
