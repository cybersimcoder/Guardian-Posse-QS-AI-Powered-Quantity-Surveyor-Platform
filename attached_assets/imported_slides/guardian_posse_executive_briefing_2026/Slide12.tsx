import React, { useState, useEffect, useRef } from "react";
const Slide12: React.FC = () => {
  const outerRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({
    s: 1,
    x: 0,
    y: 0
  });
  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const s = Math.min(w / 1280, h / 720);
      setLayout({
        s,
        x: (w - 1280 * s) / 2,
        y: (h - 720 * s) / 2
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return <div id="slide-12" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-12" style={{
      position: "absolute",
      width: "1280px",
      height: "720px",
      overflow: "hidden",
      transformOrigin: "top left",
      color: "#FFFFFF",
      backgroundColor: "#06192D",
      transform: `scale(${layout.s})`,
      left: layout.x + "px",
      top: layout.y + "px"
    }}><div key={0} style={{
        position: "absolute",
        left: "28.8px",
        top: "17.28px",
        width: "26.88px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C",
        borderRadius: "4.8px"
      }} /><div key={1} style={{
        position: "absolute",
        left: "28.8px",
        top: "17.28px",
        width: "26.88px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(8pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(8pt * var(--pptx-font-scale, 1))",
            fontWeight: "700",
            color: "#06192D"
          }}>{"GP"}</span></p></div><div key={2} style={{
        position: "absolute",
        left: "62.4px",
        top: "17.28px",
        width: "240px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Guardian Posse LLC"}</span></p></div><div key={3} style={{
        position: "absolute",
        left: "38.4px",
        top: "72px",
        width: "403.2px",
        height: "24.96px",
        boxSizing: "border-box",
        backgroundColor: "#06192D",
        border: "1px solid #E2B33C",
        borderRadius: "5.76px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(8pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(8pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"NUCLEAR DECOMMISSIONING"}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "38.4px",
        top: "105.6px",
        width: "499.2px",
        height: "211.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.32",
          fontSize: "calc(32pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(32pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"$500B+ Backlog."}</span></p><p style={{
          lineHeight: "1.32",
          fontSize: "calc(32pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(32pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Zero Verified"}</span></p><p style={{
          lineHeight: "1.32",
          fontSize: "calc(32pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(32pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Receipts."}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "38.4px",
        top: "105.6px",
        width: "499.2px",
        height: "62.4px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(32pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(32pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"$500B+"}</span></p></div><div key={6} style={{
        position: "absolute",
        left: "38.4px",
        top: "336px",
        width: "499.2px",
        height: "67.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.62",
          fontSize: "calc(10.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(10.5pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#99AABB"
          }}>{"The DOE nuclear decommissioning liability spans 75+ years. Every Final Status Survey package is a legal instrument \u2014 and today, none are cryptographically verified."}</span></p></div><div key={7} style={{
        position: "absolute",
        left: "38.4px",
        top: "417.6px",
        width: "508.8px",
        height: "187.2px",
        boxSizing: "border-box",
        backgroundColor: "#0A1A08",
        border: "1px solid #E2B33C"
      }} /><div key={8} style={{
        position: "absolute",
        left: "57.6px",
        top: "430.08px",
        width: "470.4px",
        height: "24.96px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(9pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(9pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"THE COST OF AN UNVERIFIED FSS"}</span></p></div><div key={9} style={{
        position: "absolute",
        left: "57.6px",
        top: "458.88px",
        width: "470.4px",
        height: "134.4px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.68",
          fontSize: "calc(9.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(9.5pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#99AABB"
          }}>{"A single contested Final Status Survey can delay site release by years and add $50M\u2013$200M in remediation cost. Guardian Posse receipts prevent that dispute from the moment the instrument fires."}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "566.4px",
        top: "69.12px",
        width: "681.6px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #112233"
      }} /><div key={11} style={{
        position: "absolute",
        left: "566.4px",
        top: "69.12px",
        width: "4.8px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={12} style={{
        position: "absolute",
        left: "576px",
        top: "73.92px",
        width: "662.4px",
        height: "24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Self-Verifying FSS Package"}</span></p></div><div key={13} style={{
        position: "absolute",
        left: "576px",
        top: "97.92px",
        width: "662.4px",
        height: "31.68px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(8.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(8.5pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#99AABB"
          }}>{"Every MARSSIM reading, ALARA dose event, and contamination scan receipted the moment it leaves the instrument \u2014 before any human touches the data."}</span></p></div><div key={14} style={{
        position: "absolute",
        left: "566.4px",
        top: "193.92px",
        width: "681.6px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #112233"
      }} /><div key={15} style={{
        position: "absolute",
        left: "566.4px",
        top: "193.92px",
        width: "4.8px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={16} style={{
        position: "absolute",
        left: "576px",
        top: "198.72px",
        width: "662.4px",
        height: "24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Session Boundary Proof (Gap A)"}</span></p></div><div key={17} style={{
        position: "absolute",
        left: "576px",
        top: "222.72px",
        width: "662.4px",
        height: "31.68px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(8.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(8.5pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#99AABB"
          }}>{"Cryptographic proof that no measurement session was interrupted, spliced, or replayed. Gap A is a formal property \u2014 not a claim, a mathematical proof."}</span></p></div><div key={18} style={{
        position: "absolute",
        left: "566.4px",
        top: "318.72px",
        width: "681.6px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #112233"
      }} /><div key={19} style={{
        position: "absolute",
        left: "566.4px",
        top: "318.72px",
        width: "4.8px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={20} style={{
        position: "absolute",
        left: "576px",
        top: "323.52px",
        width: "662.4px",
        height: "24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Multi-Sensor Co-Location Proof (Gap B)"}</span></p></div><div key={21} style={{
        position: "absolute",
        left: "576px",
        top: "347.52px",
        width: "662.4px",
        height: "31.68px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(8.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(8.5pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#99AABB"
          }}>{"Proof that readings from multiple sensors at the same location are genuinely co-located \u2014 not assembled after the fact."}</span></p></div><div key={22} style={{
        position: "absolute",
        left: "566.4px",
        top: "443.52px",
        width: "681.6px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #112233"
      }} /><div key={23} style={{
        position: "absolute",
        left: "566.4px",
        top: "443.52px",
        width: "4.8px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={24} style={{
        position: "absolute",
        left: "576px",
        top: "448.32px",
        width: "662.4px",
        height: "24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Auditor Re-Derivation"}</span></p></div><div key={25} style={{
        position: "absolute",
        left: "576px",
        top: "472.32px",
        width: "662.4px",
        height: "31.68px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(8.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(8.5pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#99AABB"
          }}>{"Any NRC auditor, DOE inspector, or independent reviewer can re-derive the complete chain from raw telemetry without trusting any Guardian Posse system."}</span></p></div><div key={26} style={{
        position: "absolute",
        left: "566.4px",
        top: "568.32px",
        width: "681.6px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #112233"
      }} /><div key={27} style={{
        position: "absolute",
        left: "566.4px",
        top: "568.32px",
        width: "4.8px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={28} style={{
        position: "absolute",
        left: "576px",
        top: "573.12px",
        width: "662.4px",
        height: "24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(10pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"10 CFR 73.54 Compliance Mapping"}</span></p></div><div key={29} style={{
        position: "absolute",
        left: "576px",
        top: "597.12px",
        width: "662.4px",
        height: "31.68px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(8.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(8.5pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#99AABB"
          }}>{"Every governance receipt maps to a named 10 CFR 73.54 citation \u2014 the cyber protection rule now extended to AI-assisted inspection systems."}</span></p></div><div key={30} style={{
        position: "absolute",
        left: "28.8px",
        top: "662.4px",
        width: "528px",
        height: "21.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(7pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(7pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#445566"
          }}>{"CONFIDENTIAL \u2014 GUARDIAN POSSE LLC \u2014 2026"}</span></p></div><div key={31} style={{
        position: "absolute",
        left: "816px",
        top: "662.4px",
        width: "115.2px",
        height: "21.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(7pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(7pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#445566"
          }}>{"12 / 18"}</span></p></div></div></div>;
};
export default Slide12;
