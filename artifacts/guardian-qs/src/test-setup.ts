/**
 * Vitest global setup for @workspace/guardian-qs
 * Polyfills browser APIs that jsdom does not implement.
 */

// ResizeObserver polyfill — required by components that use useResizeObserver
// or Radix UI primitives that observe element sizes.
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

// IntersectionObserver polyfill — required by scroll-aware components.
if (typeof globalThis.IntersectionObserver === "undefined") {
  globalThis.IntersectionObserver = class IntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
}

// HTMLCanvasElement.getContext stub — prevents "Not implemented" errors
// when chart components try to create a 2D canvas context in jsdom.
if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = () => null;
}

// offsetWidth stub — jsdom reports 0 for all elements, which breaks nav
// layout calculations that rely on measured element widths. Return
// element-type-aware defaults so GlobalNav overflow calculations see a
// wide container with small per-button widths (all menus fit).
//   div / nav / section / main → 2000px (container)
//   button                     →   80px (dropdown trigger)
//   a                          →   90px (direct link)
//   span / img / svg           →   24px (inline element)
// Individual tests can override via Object.defineProperty if needed.
if (typeof HTMLElement !== "undefined") {
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get() {
      const tag = this.tagName?.toLowerCase() ?? "";
      if (tag === "button") return 80;
      if (tag === "a") return 90;
      if (tag === "span" || tag === "img" || tag === "svg") return 24;
      // div, nav, section, main, etc. — act as wide containers
      return 2000;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get() { return 40; },
  });
}
