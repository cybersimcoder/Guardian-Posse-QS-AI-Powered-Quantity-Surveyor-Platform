import { useState, useRef, useEffect, type ReactNode, type KeyboardEvent } from "react";
import { brand, type, space } from "./tokens";

/**
 * JargonTip — wraps a technical term with a "?" affordance that opens an
 * accessible 2-3 sentence plain-English explanation on hover, focus, or tap.
 *
 * Accessibility:
 *  - Keyboard: TAB to the term, ENTER/SPACE/? toggles, ESC closes
 *  - Screen reader: aria-describedby links the popover to the term
 *  - Touch: tap to open, tap-outside to close
 *  - Older users: 17px popover text, 1.7 line-height, high-contrast border
 *
 * Usage:
 *   <JargonTip term="Fp" plain="The horizontal seismic force a building code
 *     says you must design hangers to resist." />
 */
export interface JargonTipProps {
  /** The technical term as it appears in the sentence. */
  term: string;
  /** The 1-3 sentence plain explanation. No jargon. */
  plain: string;
  /** Optional citation, e.g. "ASCE 7-22 §13.3.1". */
  source?: string;
  /** Optional richer body — supports inline JSX. */
  children?: ReactNode;
}

export function JargonTip({ term, plain, source, children }: JargonTipProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const popId = useRef(`jt-${Math.random().toString(36).slice(2, 9)}`).current;

  useEffect(() => {
    if (!open) return;
    // pointerdown handles mouse + touch + pen uniformly (mousedown alone misses
    // touch in some Safari versions and lets a stale tooltip linger).
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    // Close on focus moving outside the wrapper — keyboard users tabbing away
    // should not leave a stale tooltip open behind them.
    const onFocusOut = (e: FocusEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.relatedTarget as Node | null)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    const wrap = wrapRef.current;
    wrap?.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      wrap?.removeEventListener("focusout", onFocusOut);
    };
  }, [open]);

  const onTermKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Enter" || e.key === " " || e.key === "?") {
      e.preventDefault();
      setOpen((o: boolean) => !o);
    }
  };

  return (
    <span ref={wrapRef} style={{ position: "relative", display: "inline-block", whiteSpace: "nowrap" }}>
      <button
        type="button"
        onClick={() => setOpen((o: boolean) => !o)}
        onMouseEnter={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        onKeyDown={onTermKey}
        aria-describedby={open ? popId : undefined}
        aria-expanded={open}
        style={{
          background: "none",
          border: "none",
          padding: 0,
          margin: 0,
          color: "inherit",
          font: "inherit",
          cursor: "help",
          borderBottom: `1px dotted ${brand.primary}`,
          display: "inline",
        }}
      >
        {term}
        <sup
          aria-hidden="true"
          style={{
            marginLeft: 2,
            fontSize: "0.7em",
            color: brand.primary,
            fontWeight: 700,
          }}
        >
          ?
        </sup>
      </button>

      {open && (
        <span
          id={popId}
          role="tooltip"
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            zIndex: 1000,
            width: 320,
            maxWidth: "min(320px, 92vw)",
            padding: `${space.md}px ${space.lg}px`,
            background: brand.card,
            border: `1px solid ${brand.primary}`,
            borderRadius: 8,
            color: brand.text,
            fontSize: type.md,
            lineHeight: type.lineLoose,
            fontFamily: "'Raleway', sans-serif",
            fontWeight: 400,
            textTransform: "none",
            letterSpacing: 0,
            whiteSpace: "normal",
            boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
            textAlign: "left",
          }}
        >
          <strong style={{ color: brand.primary, display: "block", marginBottom: 4 }}>
            {term}
          </strong>
          {plain}
          {children}
          {source && (
            <span
              style={{
                display: "block",
                marginTop: space.sm,
                paddingTop: space.sm,
                borderTop: `1px dashed ${brand.border}`,
                fontSize: type.sm,
                color: brand.textMuted,
                fontFamily: "'JetBrains Mono', ui-monospace, monospace",
              }}
            >
              {source}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
