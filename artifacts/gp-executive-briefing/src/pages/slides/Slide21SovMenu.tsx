import React, { useState, useEffect, useRef } from "react";

const Slide21SovMenu: React.FC = () => {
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

  const pillars = [
    {
      num: "01",
      label: "Codec Stack",
      color: "#4F7FFF",
      items: [
        "Codebook Sovereignty",
        "Codeword Encryption",
        "Nucleus Codec Attestation",
        "VeriGate Sovereign Bridge",
        "Sovereign Platform Network",
        "AI Intelligence Router",
      ],
    },
    {
      num: "02",
      label: "Infrastructure",
      color: "#2EC4B6",
      items: [
        "GP_RTOS AI Stack",
        "PCM⁴ Sovereignty Stack",
        "Home Network Sovereignty",
        "Quadradisic Compute",
        "Grid Sovereignty Chain",
        "AI Transparency Chain",
      ],
    },
    {
      num: "03",
      label: "Comms & Legal",
      color: "#E2B33C",
      items: [
        "Sovereign Messenger",
        "MINT Networking",
        "Emergency Management",
        "Drone Command Hub",
        "Sovereign Visibility",
        "VCG Trade Governance",
      ],
    },
    {
      num: "04",
      label: "Medical",
      color: "#F87171",
      items: [
        "Medical Breakthroughs Hub",
        "Sensor Fusion Chain",
        "Psychology Chain",
        "CIED Chain",
        "CGM Chain",
        "BCI Chain",
      ],
    },
  ];

  return (
    <div
      id="slide-21"
      ref={outerRef}
      className="w-screen h-screen overflow-hidden relative"
      style={{ backgroundColor: "#000" }}
    >
      <div
        id="slide-inner-21"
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
              fontFamily: "'Inter', sans-serif",
              fontWeight: 700,
              color: "#4F7FFF",
            }}
          >
            THE SOVEREIGNTY MENU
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
          <span
            style={{
              fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
              fontWeight: 700,
              color: "#06192D",
            }}
          >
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
          <span
            style={{
              fontSize: "calc(11pt * var(--pptx-font-scale, 1))",
              fontWeight: 700,
              color: "#FFFFFF",
            }}
          >
            Guardian Posse LLC
          </span>
        </div>

        {/* Title */}
        <div
          style={{
            position: "absolute",
            left: "48px",
            top: "62px",
            width: "1184px",
            textAlign: "center",
          }}
        >
          <p
            style={{
              fontSize: "calc(26pt * var(--pptx-font-scale, 1))",
              fontWeight: 700,
              margin: 0,
              color: "#FFFFFF",
            }}
          >
            Four Pillars. Twenty-Nine Capabilities. One Chain.
          </p>
        </div>
        <div
          style={{
            position: "absolute",
            left: "48px",
            top: "106px",
            width: "1184px",
            textAlign: "center",
          }}
        >
          <p
            style={{
              fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
              margin: 0,
              color: "#99AABB",
            }}
          >
            Every GP capability maps to one of four sovereign domains — all governed by the same codec, same evidence chain, same audit standard.
          </p>
        </div>

        {/* 4-column pillar cards */}
        {pillars.map((pillar, idx) => {
          const left = 28 + idx * 308;
          return (
            <div key={idx}>
              {/* Card background */}
              <div
                style={{
                  position: "absolute",
                  left: `${left}px`,
                  top: "148px",
                  width: "295px",
                  height: "538px",
                  backgroundColor: "#0A2240",
                  border: `1px solid ${pillar.color}`,
                  boxSizing: "border-box",
                }}
              />
              {/* Pillar number */}
              <div
                style={{
                  position: "absolute",
                  left: `${left}px`,
                  top: "156px",
                  width: "295px",
                  textAlign: "center",
                }}
              >
                <span
                  style={{
                    fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
                    fontWeight: 700,
                    color: pillar.color,
                  }}
                >
                  {pillar.num}
                </span>
              </div>
              {/* Pillar label */}
              <div
                style={{
                  position: "absolute",
                  left: `${left}px`,
                  top: "182px",
                  width: "295px",
                  textAlign: "center",
                  padding: "0 12px",
                  boxSizing: "border-box",
                }}
              >
                <span
                  style={{
                    fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
                    fontWeight: 700,
                    color: "#FFFFFF",
                  }}
                >
                  {pillar.label}
                </span>
              </div>
              {/* Divider */}
              <div
                style={{
                  position: "absolute",
                  left: `${left + 24}px`,
                  top: "222px",
                  width: "247px",
                  height: "1px",
                  backgroundColor: pillar.color,
                  opacity: 0.4,
                }}
              />
              {/* Capability list */}
              <div
                style={{
                  position: "absolute",
                  left: `${left + 20}px`,
                  top: "238px",
                  width: "255px",
                }}
              >
                {pillar.items.map((item, i) => (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "18px",
                    }}
                  >
                    <div
                      style={{
                        width: "5px",
                        height: "5px",
                        backgroundColor: pillar.color,
                        flexShrink: 0,
                        opacity: i === 0 ? 1 : 0.55,
                      }}
                    />
                    <span
                      style={{
                        fontSize: "calc(11pt * var(--pptx-font-scale, 1))",
                        color: i === 0 ? "#FFFFFF" : "#99AABB",
                        fontWeight: i === 0 ? 600 : 400,
                        lineHeight: 1.3,
                      }}
                    >
                      {item}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}

        {/* Footer */}
        <div
          style={{
            position: "absolute",
            left: "29px",
            top: "697px",
            fontSize: "calc(9pt * var(--pptx-font-scale, 1))",
            color: "#445566",
          }}
        >
          CONFIDENTIAL — GUARDIAN POSSE LLC — 2026
        </div>
        <div
          style={{
            position: "absolute",
            right: "29px",
            top: "697px",
            fontSize: "calc(9pt * var(--pptx-font-scale, 1))",
            color: "#445566",
          }}
        >
          21 / 23
        </div>
      </div>
    </div>
  );
};

export default Slide21SovMenu;
