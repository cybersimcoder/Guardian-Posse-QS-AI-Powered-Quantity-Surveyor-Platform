import React, { useState, useEffect, useRef } from "react";

const Slide22SovImpact: React.FC = () => {
  const outerRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({ s: 1, x: 0, y: 0 });

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const s = Math.min(w / 1280, h / 720);
      setLayout({ s, x: (w - 1280 * s) / 2, y: (h - 720 * s) / 2 });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const rows = [
    {
      pillar: "Codec Stack",
      color: "#4F7FFF",
      risk: "Unverified AI output creates liability exposure and audit failure.",
      impact: "Every byte carries a re-derivable receipt. No receipt means no output.",
      value: "Replaces self-reported compliance with cryptographic proof.",
    },
    {
      pillar: "Infrastructure",
      color: "#2EC4B6",
      risk: "OT/RTOS systems have no AI governance layer — regulators are catching up fast.",
      impact: "Governance fires at chip interrupt speed before any decision reaches the network.",
      value: "Closes the CMMC / NRC audit gap without rearchitecting the plant.",
    },
    {
      pillar: "Comms & Legal",
      color: "#E2B33C",
      risk: "Communications and legal records lack traceable, court-admissible AI provenance.",
      impact: "Sovereign messaging and operator testimony binding produce cross-examination-ready packages.",
      value: "Turns AI-assisted legal work into an asset, not a liability.",
    },
    {
      pillar: "Medical",
      color: "#F87171",
      risk: "AI-assisted diagnostics carry no regulatory audit trail; FDA/CMS scrutiny is accelerating.",
      impact: "Sensor fusion, device telemetry, and clinical AI outputs anchored to VeriGate evidence chain.",
      value: "Patient-safety governance with the same receipts a CMMC auditor trusts.",
    },
  ];

  return (
    <div
      id="slide-22"
      ref={outerRef}
      className="w-screen h-screen overflow-hidden relative"
      style={{ backgroundColor: "#000" }}
    >
      <div
        id="slide-inner-22"
        style={{
          position: "absolute",
          width: "1280px",
          height: "720px",
          overflow: "hidden",
          transformOrigin: "top left",
          color: "#FFFFFF",
          backgroundColor: "#1A3A5C",
          transform: `scale(${layout.s})`,
          left: layout.x + "px",
          top: layout.y + "px",
          fontFamily: "'Inter', sans-serif",
        }}
      >
        {/* Header badge */}
        <div
          style={{
            position: "absolute",
            left: "449px",
            top: "16px",
            width: "382px",
            height: "34px",
            backgroundColor: "#06192D",
            border: "1px solid #4F7FFF",
            borderRadius: "8px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <span
            style={{
              fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
              fontWeight: 700,
              color: "#4F7FFF",
            }}
          >
            SOVEREIGNTY MENU — PILLAR IMPACT
          </span>
        </div>

        {/* GP logo mark */}
        <div
          style={{
            position: "absolute",
            left: "29px",
            top: "17px",
            width: "27px",
            height: "27px",
            backgroundColor: "#E2B33C",
            borderRadius: "5px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <span style={{ fontSize: "calc(10pt * var(--pptx-font-scale, 1))", fontWeight: 700, color: "#06192D" }}>
            GP
          </span>
        </div>
        <div
          style={{
            position: "absolute",
            left: "62px",
            top: "17px",
            display: "flex",
            alignItems: "center",
            height: "27px",
          }}
        >
          <span style={{ fontSize: "calc(11pt * var(--pptx-font-scale, 1))", fontWeight: 700, color: "#FFFFFF" }}>
            Guardian Posse LLC
          </span>
        </div>

        {/* Title */}
        <div style={{ position: "absolute", left: "48px", top: "64px", width: "1184px", textAlign: "center" }}>
          <p style={{ fontSize: "calc(24pt * var(--pptx-font-scale, 1))", fontWeight: 700, margin: 0, color: "#FFFFFF" }}>
            What Each Pillar Means for Your Business
          </p>
        </div>

        {/* Column headers */}
        {["Pillar", "Risk Without GP", "What GP Delivers", "Business Value"].map((h, i) => {
          const lefts = [48, 248, 578, 910];
          const widths = [185, 315, 315, 310];
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: `${lefts[i]}px`,
                top: "118px",
                width: `${widths[i]}px`,
                borderBottom: "1px solid rgba(125,211,252,0.35)",
                paddingBottom: "6px",
              }}
            >
              <span
                style={{
                  fontSize: "calc(9pt * var(--pptx-font-scale, 1))",
                  fontWeight: 700,
                  color: "#7DD3FC",
                  letterSpacing: "0.1em",
                  textTransform: "uppercase" as const,
                }}
              >
                {h}
              </span>
            </div>
          );
        })}

        {/* Rows */}
        {rows.map((row, idx) => {
          const top = 148 + idx * 128;
          const rowBg = idx % 2 === 0 ? "rgba(255,255,255,0.03)" : "transparent";
          return (
            <div key={idx}>
              {/* Row background */}
              <div
                style={{
                  position: "absolute",
                  left: "40px",
                  top: `${top - 8}px`,
                  width: "1200px",
                  height: "120px",
                  backgroundColor: rowBg,
                  borderLeft: `3px solid ${row.color}`,
                  boxSizing: "border-box",
                }}
              />

              {/* Pillar name */}
              <div style={{ position: "absolute", left: "52px", top: `${top + 20}px`, width: "185px" }}>
                <span
                  style={{
                    fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
                    fontWeight: 700,
                    color: row.color,
                  }}
                >
                  {row.pillar}
                </span>
              </div>

              {/* Risk */}
              <div style={{ position: "absolute", left: "248px", top: `${top}px`, width: "315px", paddingRight: "16px", boxSizing: "border-box" }}>
                <p style={{ fontSize: "calc(11pt * var(--pptx-font-scale, 1))", color: "#99AABB", margin: 0, lineHeight: 1.5 }}>
                  {row.risk}
                </p>
              </div>

              {/* What GP delivers */}
              <div style={{ position: "absolute", left: "578px", top: `${top}px`, width: "315px", paddingRight: "16px", boxSizing: "border-box" }}>
                <p style={{ fontSize: "calc(11pt * var(--pptx-font-scale, 1))", color: "#FFFFFF", margin: 0, lineHeight: 1.5 }}>
                  {row.impact}
                </p>
              </div>

              {/* Business value */}
              <div style={{ position: "absolute", left: "910px", top: `${top}px`, width: "330px" }}>
                <p style={{ fontSize: "calc(11pt * var(--pptx-font-scale, 1))", color: row.color, margin: 0, lineHeight: 1.5, fontWeight: 600 }}>
                  {row.value}
                </p>
              </div>
            </div>
          );
        })}

        {/* Footer */}
        <div style={{ position: "absolute", left: "29px", top: "697px", fontSize: "calc(9pt * var(--pptx-font-scale, 1))", color: "#445566" }}>
          CONFIDENTIAL — GUARDIAN POSSE LLC — 2026
        </div>
        <div style={{ position: "absolute", right: "29px", top: "697px", fontSize: "calc(9pt * var(--pptx-font-scale, 1))", color: "#445566" }}>
          22 / 23
        </div>
      </div>
    </div>
  );
};

export default Slide22SovImpact;
