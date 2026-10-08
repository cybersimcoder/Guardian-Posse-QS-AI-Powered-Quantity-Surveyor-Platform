import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ReceiptDestinationsPanel, RECEIPT_DESTINATIONS, MODEL_QUALIFICATION_COPY } from "./ReceiptDestinationsPanel";

describe("ReceiptDestinationsPanel", () => {
  it("renders every read-only destination link and boundary copy", () => {
    const html = renderToStaticMarkup(<ReceiptDestinationsPanel scope="White-label scope." />);
    for (const d of RECEIPT_DESTINATIONS) { expect(html).toContain(`href="${d.path}"`); expect(html).toContain(`link-receipt-${d.id}`); }
    expect(html).toContain("Nothing here fetches ledger data");
    expect(html).toContain("unavailable");
  });
  it("keeps the model UNQUALIFIED and separates advisory config from training", () => {
    expect(MODEL_QUALIFICATION_COPY.status).toBe("UNQUALIFIED");
    expect(MODEL_QUALIFICATION_COPY.advisory).toMatch(/not training/);
    expect(MODEL_QUALIFICATION_COPY.requirement).toMatch(/post-training task evaluation/);
  });
});
