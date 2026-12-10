import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Props = {
  ariaLabel: string;
  children: ReactNode;
  cardWidth?: number;
};

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function ToolRail({ ariaLabel, children, cardWidth = 288 }: Props) {
  const railRef = useRef<HTMLDivElement | null>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const update = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    update();
    const el = railRef.current;
    if (!el) return;
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [update]);

  const scrollBy = (dir: 1 | -1) => {
    const el = railRef.current;
    if (!el) return;
    const step = Math.max(cardWidth, el.clientWidth - cardWidth);
    // Respect prefers-reduced-motion — JS smooth scroll is not covered by
    // CSS-level motion overrides, so we gate it explicitly.
    el.scrollBy({ left: dir * step, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };

  const items = Children.toArray(children);

  // py-2 inside the rail gives focus rings room to breathe so the parent
  // card's overflow-hidden never clips the keyboard outline.
  const railClass = [
    "flex gap-3 overflow-x-auto snap-x snap-mandatory pb-3 py-2 -mx-1 px-1",
    reducedMotion ? "" : "scroll-smooth",
  ].filter(Boolean).join(" ");

  return (
    <div className="relative group/rail" role="region" aria-label={ariaLabel}>
      <div ref={railRef} className={railClass} style={{ scrollbarWidth: "thin" }}>
        {items.map((child, i) => (
          <div
            key={i}
            className="snap-start shrink-0"
            style={{ width: `${cardWidth}px` }}
          >
            {child}
          </div>
        ))}
      </div>

      {/* edge fades — cosmetic only, hidden from AT */}
      <div
        className={`pointer-events-none absolute left-0 top-0 bottom-3 w-10 bg-gradient-to-r from-card to-transparent transition-opacity duration-200 ${canPrev ? "opacity-100" : "opacity-0"}`}
        aria-hidden="true"
      />
      <div
        className={`pointer-events-none absolute right-0 top-0 bottom-3 w-10 bg-gradient-to-l from-card to-transparent transition-opacity duration-200 ${canNext ? "opacity-100" : "opacity-0"}`}
        aria-hidden="true"
      />

      {/* Arrow buttons — only mounted when actionable, so they're never
          stale targets for tab order or screen readers. */}
      {canPrev && (
        <button
          type="button"
          onClick={() => scrollBy(-1)}
          aria-label="Scroll left"
          className="hidden sm:flex absolute left-1 top-1/2 -translate-y-1/2 -mt-1 w-9 h-9 items-center justify-center rounded-full bg-background/90 border border-border text-foreground shadow-md transition-opacity duration-200 hover:bg-background opacity-0 group-hover/rail:opacity-100 focus-visible:opacity-100"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      )}
      {canNext && (
        <button
          type="button"
          onClick={() => scrollBy(1)}
          aria-label="Scroll right"
          className="hidden sm:flex absolute right-1 top-1/2 -translate-y-1/2 -mt-1 w-9 h-9 items-center justify-center rounded-full bg-background/90 border border-border text-foreground shadow-md transition-opacity duration-200 hover:bg-background opacity-0 group-hover/rail:opacity-100 focus-visible:opacity-100"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}
