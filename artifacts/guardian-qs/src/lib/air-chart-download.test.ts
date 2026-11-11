import { afterEach, describe, expect, it, vi } from "vitest";
import { airChartPng, downloadAirChartBlob } from "./air-chart-download";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function setup(fail = false, nullBlob = false) {
  const revoke = vi.fn();
  vi.stubGlobal("URL", { createObjectURL: vi.fn(() => "blob:chart"), revokeObjectURL: revoke });
  vi.stubGlobal("Image", class {
    naturalWidth = 960;
    naturalHeight = 760;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_: string) { queueMicrotask(() => fail ? this.onerror?.() : this.onload?.()); }
  });
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
  const toBlob = vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (this: HTMLCanvasElement, callback) {
    expect(this.width).toBe(1920);
    expect(this.height).toBe(1520);
    callback(nullBlob ? null : new Blob(["png"], { type: "image/png" }));
  });
  return { revoke, drawImage, toBlob };
}

describe("air chart image download", () => {
  it("creates a double-resolution PNG and releases the intermediate URL", async () => {
    const { revoke, drawImage, toBlob } = setup();
    const blob = await airChartPng('<svg xmlns="http://www.w3.org/2000/svg" width="960" height="760"/>');
    expect(blob.type).toBe("image/png");
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1920, 1520);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), "image/png");
    expect(revoke).toHaveBeenCalledWith("blob:chart");
  });
  it("reports conversion failure instead of downloading an empty image", async () => {
    const { revoke } = setup(true);
    await expect(airChartPng("<svg/>")).rejects.toThrow("could not be rendered");
    expect(revoke).toHaveBeenCalledWith("blob:chart");
  });
  it("rejects a missing canvas image and cleans up", async () => {
    const { revoke } = setup(false, true);
    await expect(airChartPng("<svg/>")).rejects.toThrow("PNG creation failed");
    expect(revoke).toHaveBeenCalledWith("blob:chart");
  });
  it("clicks a named download and removes the temporary anchor", () => {
    setup();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("air-chart-test.png");
      expect(this.href).toContain("blob:chart");
      expect(this.isConnected).toBe(true);
    });
    downloadAirChartBlob("air-chart-test.png", new Blob(["png"], { type: "image/png" }));
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector('a[download="air-chart-test.png"]')).toBeNull();
  });
});
