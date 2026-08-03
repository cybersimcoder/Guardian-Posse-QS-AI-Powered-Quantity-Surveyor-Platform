import React, { useState, useEffect, useRef } from "react";

const Slide23SovNumbers: React.FC = () => {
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

  const stats = [
    { num: "4", label: "Sovereign Pillars", sub: "Codec · Infrastructure · Comms & Legal · Medical", color: "#4F7FFF" },
    { num: "29", label: "Distinct Capabilities", sub: "Spanning every regulated domain GP operates in", color: "#2EC4B6" },
    { num: "1", label: "Root Evidence Chain", sub: "VeriGate V3 — every pillar anchors to the same ledger", color: "#E2B33C" },
    { num: "504", label: "Patents Filed", sub: "The IP moat protecting every capability in the menu", color: "#F87171" },
  ];

  return (
    <div
      id="slide-23"
      ref={outerRef}
      className="w-screen h-screen overflow-hidden relative"
      style={{ backgroundColor: "#000" }}
    >
      <div
        id="slide-inner-23"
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
          <span style={{ fontSize: "calc(13pt * var(--pptx-font-scale, 1))", fontWeight: 700, color: "#4F7FFF" }}>
            THE SOVEREIGNTY MENU — BY THE NUMBERS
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
          <p style={{ fontSize: "calc(26pt * var(--pptx-font-scale, 1))", fontWeight: 700, margin: 0, color: "#FFFFFF" }}>
            One Platform. Complete Coverage.
          </p>
        </div>
        <div style={{ position: "absolute", left: "48px", top: "110px", width: "1184px", textAlign: "center" }}>
          <p style={{ fontSize: "calc(14pt * var(--pptx-font-scale, 1))", margin: 0, color: "#99AABB" }}>
            The Sovereignty Menu is not a feature list — it is an architectural proof that GP governs every domain where AI creates risk.
          </p>
        </div>

        {/* Stats row */}
        {stats.map((stat, idx) => {
          const left = 48 + idx * 298;
          return (
            <div key={idx}>
              {/* Card */}
              <div
                style={{
                  position: "absolute",
                  left: `${left}px`,
                  top: "168px",
                  width: "280px",
                  height: "310px",
                  backgroundColor: "#0A2240",
                  border: `1px solid ${stat.color}`,
                  boxSizing: "border-box",
                }}
              />
              {/* Large number */}
              <div
                style={{
                  position: "absolute",
                  left: `${left}px`,
                  top: "200px",
                  width: "280px",
                  textAlign: "center",
                }}
              >
                <span
                  style={{
                    fontSize: "calc(64pt * var(--pptx-font-scale, 1))",
                    fontWeight: 700,
                    color: stat.color,
                    lineHeight: 1,
                  }}
                >
                  {stat.num}
                </span>
              </div>
              {/* Label */}
              <div
                style={{
                  position: "absolute",
                  left: `${left}px`,
                  top: "338px",
                  width: "280px",
                  textAlign: "center",
                  padding: "0 12px",
                  boxSizing: "border-box",
                }}
              >
                <span
                  style={{
                    fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
                    fontWeight: 700,
                    color: "#FFFFFF",
                  }}
                >
                  {stat.label}
                </span>
              </div>
              {/* Sub */}
              <div
                style={{
                  position: "absolute",
                  left: `${left}px`,
                  top: "372px",
                  width: "280px",
                  textAlign: "center",
                  padding: "0 14px",
                  boxSizing: "border-box",
                }}
              >
                <span
                  style={{
                    fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
                    color: "#99AABB",
                    lineHeight: 1.4,
                  }}
                >
                  {stat.sub}
                </span>
              </div>
            </div>
          );
        })}

        {/* Closing statement band */}
        <div
          style={{
            position: "absolute",
            left: "48px",
            top: "516px",
            width: "1184px",
            height: "64px",
            backgroundColor: "#06192D",
            border: "1px solid rgba(125,211,252,0.4)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <span
            style={{
              fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
              fontWeight: 700,
              color: "#7DD3FC",
              letterSpacing: "0.05em",
            }}
          >
            No competitor can replicate this surface without licensing or infringement. The Sovereignty Menu is the moat.
          </span>
        </div>

        {/* Next step prompt */}
        <div style={{ position: "absolute", left: "48px", top: "610px", width: "1184px", textAlign: "center" }}>
          <p style={{ fontSize: "calc(13pt * var(--pptx-font-scale, 1))", color: "#99AABB", margin: 0 }}>
            Ready to map your regulatory gap to the Sovereignty Menu?
          </p>
          <p style={{ fontSize: "calc(16pt * var(--pptx-font-scale, 1))", fontWeight: 700, color: "#E2B33C", margin: "8px 0 0" }}>
            kojie@guardianposse.com · guardianposse.com · gpcybersecurity.com
          </p>
        </div>

        {/* Footer */}
        <div style={{ position: "absolute", left: "29px", top: "697px", fontSize: "calc(9pt * var(--pptx-font-scale, 1))", color: "#445566" }}>
          CONFIDENTIAL — GUARDIAN POSSE LLC — 2026
        </div>
        <div style={{ position: "absolute", right: "29px", top: "697px", fontSize: "calc(9pt * var(--pptx-font-scale, 1))", color: "#445566" }}>
          23 / 23
        </div>
      </div>
    </div>
  );
};

export default Slide23SovNumbers;
