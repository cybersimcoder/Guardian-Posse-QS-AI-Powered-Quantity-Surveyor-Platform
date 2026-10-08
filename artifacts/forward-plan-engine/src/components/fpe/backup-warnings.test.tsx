import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { BackupWarnings } from "./backup-warnings";
import { FILE_TYPE_LABELS } from "@/lib/fpe-format";
afterEach(cleanup);
describe("Cobra backup source notices", () => {
  it("shows source limits and treats them as text", () => {
    render(<BackupWarnings pattern={{ source_warnings: ["No CPM dependencies", "<script>invalid</script>"] }} />);
    expect(screen.getByText(/source limits and import notes/)).toBeTruthy();
    expect(screen.getByText("No CPM dependencies")).toBeTruthy();
    expect(document.querySelector("script")).toBeNull();
    expect(FILE_TYPE_LABELS.cobra_backup).toContain(".bkcp");
  });
  it("does not invent warnings for ordinary or malformed patterns", () => {
    const { container } = render(<BackupWarnings pattern={{ source_warnings: "invalid" }} />);
    expect(container.childElementCount).toBe(0);
  });
});
