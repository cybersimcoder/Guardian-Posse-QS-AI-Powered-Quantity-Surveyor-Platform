import { useEffect, useId, useRef, useState } from "react";
import { useLocation } from "wouter";
import { CATEGORY_META } from "@/pages/Home";

export function ToolsMenu() {
  const [, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const panelId = useId();

  // Outside-click + ESC + focus return
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      const insidePanel = panelRef.current?.contains(target);
      const onTrigger = triggerRef.current?.contains(target);
      if (!insidePanel && !onTrigger) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Focus first menu item on open
  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => {
      const first = panelRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
      first?.focus();
    }, 0);
    return () => window.clearTimeout(id);
  }, [open]);

  const teal = "#00c8a0";
  const fg = "rgba(255,255,255,0.78)";

  const go = (slug: string) => {
    navigate(slug.startsWith("/") ? slug : `/${slug}`);
    setOpen(false);
    triggerRef.current?.focus();
  };

  // Arrow / Home / End roving among menuitems
  const onMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      panelRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []
    );
    if (items.length === 0) return;
    const active = document.activeElement as HTMLElement | null;
    const idx = items.findIndex(el => el === active);
    let next = -1;
    switch (e.key) {
      case "ArrowDown":
      case "ArrowRight":
        next = idx < 0 ? 0 : (idx + 1) % items.length;
        break;
      case "ArrowUp":
      case "ArrowLeft":
        next = idx <= 0 ? items.length - 1 : idx - 1;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = items.length - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    items[next]?.focus();
  };

  return (
    <div style={{ position: "relative", display: "inline-block" }}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={panelId}
        style={{
          background: "transparent",
          border: "none",
          color: teal,
          cursor: "pointer",
          fontFamily: "inherit",
          fontSize: 10.5,
          fontWeight: 700,
          letterSpacing: "0.04em",
          padding: 0,
        }}
        data-testid="tools-menu-trigger"
      >
        Tools {open ? "▴" : "▾"}
      </button>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="menu"
          aria-label="All tools by domain"
          onKeyDown={onMenuKeyDown}
          style={{
            position: "fixed",
            top: 100,
            left: "50%",
            transform: "translateX(-50%)",
            width: "min(1240px, calc(100vw - 24px))",
            maxHeight: "min(78vh, 760px)",
            overflowY: "auto",
            background: "rgba(8, 11, 13, 0.985)",
            border: "1px solid rgba(0,200,160,0.28)",
            borderRadius: 16,
            backdropFilter: "blur(14px)",
            WebkitBackdropFilter: "blur(14px)",
            boxShadow: "0 28px 70px rgba(0,0,0,0.7), 0 0 0 1px rgba(0,200,160,0.05)",
            padding: "20px 22px 24px",
            zIndex: 100,
            fontFamily: "'Raleway', system-ui, sans-serif",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              marginBottom: 14,
              paddingBottom: 10,
              borderBottom: "1px solid rgba(255,255,255,0.06)",
            }}
          >
            <div>
              <div
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 10,
                  color: teal,
                  letterSpacing: "0.18em",
                  textTransform: "uppercase",
                  fontWeight: 700,
                }}
              >
                All Tools by Domain
              </div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.55)", marginTop: 2 }}>
                Pick any tool — same engine, same audit chain.
              </div>
            </div>
            <button
              type="button"
              onClick={() => { setOpen(false); triggerRef.current?.focus(); }}
              aria-label="Close menu"
              style={{
                background: "transparent",
                border: "1px solid rgba(255,255,255,0.15)",
                color: fg,
                cursor: "pointer",
                borderRadius: 8,
                padding: "4px 10px",
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 10,
                letterSpacing: "0.08em",
              }}
            >
              ESC
            </button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
              gap: "18px 22px",
            }}
          >
            {CATEGORY_META.map(cat => (
              <div key={cat.key} style={{ minWidth: 0 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "baseline",
                    marginBottom: 8,
                    paddingBottom: 5,
                    borderBottom: "1px solid rgba(255,255,255,0.06)",
                  }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { navigate(`/#${cat.key}`); setOpen(false); triggerRef.current?.focus(); }}
                    title={`Jump to ${cat.label} on the home page`}
                    style={{
                      background: "transparent",
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                      textAlign: "left",
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 10.5,
                      fontWeight: 700,
                      letterSpacing: "0.1em",
                      textTransform: "uppercase",
                      color: "rgba(255,255,255,0.78)",
                    }}
                  >
                    {cat.label}
                  </button>
                  <span
                    style={{
                      fontFamily: "'JetBrains Mono', monospace",
                      fontSize: 9.5,
                      color: "rgba(255,255,255,0.35)",
                    }}
                  >
                    {cat.tools.length}
                  </span>
                </div>
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 1 }}>
                  {cat.tools.map(t => (
                    <li key={t.slug}>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => go(t.slug)}
                        className="km-menu-item"
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "rgba(255,255,255,0.72)",
                          cursor: "pointer",
                          fontFamily: "inherit",
                          fontSize: 12.5,
                          lineHeight: 1.4,
                          padding: "4px 6px",
                          textAlign: "left",
                          width: "100%",
                          borderRadius: 5,
                          display: "block",
                        }}
                      >
                        {t.label}
                        {t.hot && (
                          <span style={{
                            marginLeft: 6,
                            fontFamily: "'JetBrains Mono', monospace",
                            fontSize: 8,
                            color: "#d4a843",
                            letterSpacing: "0.08em",
                          }}>★</span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <style>{`
            .km-menu-item:hover, .km-menu-item:focus-visible {
              background: rgba(0,200,160,0.10) !important;
              color: #00c8a0 !important;
              outline: none;
            }
          `}</style>
        </div>
      )}
    </div>
  );
}
