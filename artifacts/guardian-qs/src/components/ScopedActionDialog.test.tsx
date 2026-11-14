import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ScopedActionDialog } from "./ScopedActionDialog";
afterEach(cleanup);
const props = () => ({ open: true, onClose: vi.fn(), bindingKey: "actor:action:hash",
  title: "Review exact action", description: "One bounded action.", details: { Scope: "fixture" },
  expiresAt: Date.now() + 60000, onAllow: vi.fn(async () => {}), onDeny: vi.fn(async () => {}) });
describe("scoped decision dialog", () => {
  it("bounds expanded review details to a scrollable viewport", () => {
    render(<ScopedActionDialog {...props()} details={{ Payload: "bounded review details ".repeat(100) }} />);
    fireEvent.click(screen.getByText("Review action details"));
    expect(screen.getByRole("dialog").className).toContain("max-h-[calc(100dvh-2rem)]");
    expect(screen.getByRole("dialog").className).toContain("overflow-y-auto");
  });
  it("blocks expired and changed review bindings without dispatch", () => {
    const p = props(); const view = render(<ScopedActionDialog {...p} expiresAt={0} />);
    fireEvent.click(screen.getByRole("button", { name: "Allow once" }));
    expect(p.onAllow).not.toHaveBeenCalled();
    view.rerender(<ScopedActionDialog {...p} bindingKey="another-actor" />);
    fireEvent.click(screen.getByRole("button", { name: "Allow once" }));
    expect(p.onAllow).not.toHaveBeenCalled();
  });
  it("serializes duplicate clicks while the decision is pending", () => {
    const p = props(); p.onAllow = vi.fn(() => new Promise<void>(() => {}));
    render(<ScopedActionDialog {...p} />);
    const button = screen.getByRole("button", { name: "Allow once" });
    fireEvent.click(button); fireEvent.click(button);
    expect(p.onAllow).toHaveBeenCalledTimes(1);
  });
});
