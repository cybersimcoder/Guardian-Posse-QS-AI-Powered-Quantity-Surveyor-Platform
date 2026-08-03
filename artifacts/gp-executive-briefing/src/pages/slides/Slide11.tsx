import React, { useState, useEffect, useRef } from "react";
import img_1 from "../../assets/images/image_1.png";
const Slide11: React.FC = () => {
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
  return <div id="slide-11" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-11" style={{
      position: "absolute",
      width: "1280px",
      height: "720px",
      overflow: "hidden",
      transformOrigin: "top left",
      color: "#FFFFFF",
      backgroundColor: "#1A3A5C",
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
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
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
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Guardian Posse LLC"}</span></p></div><div key={3} style={{
        position: "absolute",
        left: "38.4px",
        top: "72px",
        width: "316.8px",
        height: "34.56px",
        boxSizing: "border-box",
        backgroundColor: "#06192D",
        border: "1px solid #E2B33C",
        borderRadius: "7.98px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"FEDERAL SECURITY"}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "38.4px",
        top: "105.6px",
        width: "1180.8px",
        height: "52.8px",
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
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"CMMC Phase II Is in Force \u2014 Now (60 DAY PAUSE AS OF 13 JULY 2026)"}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "38.4px",
        top: "163.2px",
        width: "1152px",
        height: "28.8px",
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
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#99AABB"
          }}>{"DIB contractors handling CUI must demonstrate CMMC L2 compliance or lose contract eligibility."}</span></p></div><div key={6} style={{
        position: "absolute",
        left: "38.4px",
        top: "204.07px",
        width: "585.6px",
        height: "228.48px",
        boxSizing: "border-box",
        backgroundColor: "#200810",
        border: "1px solid #FF5F5F"
      }} /><div key={7} style={{
        position: "absolute",
        left: "57.6px",
        top: "220.67px",
        width: "547.2px",
        height: "28.8px",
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
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FF8F8F"
          }}>{"The Hegseth Directive \u2014 2025"}</span></p></div><div key={8} style={{
        position: "absolute",
        left: "57.6px",
        top: "264px",
        width: "547.2px",
        height: "134.4px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.68",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#99AABB"
          }}>{"Secretary Hegseth accelerated OT/ICS cybersecurity compliance timelines across the DIB. OT/AI integration on defense platforms now requires verified chain-of-custody \u2014 not self-reported compliance. This is the first federal directive to specifically name AI chain-of-custody as a compliance requirement."}</span></p></div><div key={9} style={{
        position: "absolute",
        left: "37.44px",
        top: "442.56px",
        width: "585.6px",
        height: "228.48px",
        boxSizing: "border-box",
        backgroundColor: "#0A1A08",
        border: "1px solid #E2B33C"
      }} /><div key={10} style={{
        position: "absolute",
        left: "57.6px",
        top: "457.04px",
        width: "547.2px",
        height: "28.8px",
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
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"110 CMMC L2 Practices \u2014 All Mapped"}</span></p></div><div key={11} style={{
        position: "absolute",
        left: "55.68px",
        top: "511.71px",
        width: "547.2px",
        height: "124.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.68",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#99AABB"
          }}>{"Every CMMC Level 2 practice maps to a PCM^RTOS receipt. The audit package is machine-readable, re-derivable, and court-admissible \u2014 generated automatically by the governance kernel at runtime. Assessment still happens \u2014 but the evidence gathering is done."}</span></p></div><div key={12} style={{
        position: "absolute",
        left: "652.8px",
        top: "215.04px",
        width: "4.8px",
        height: "13.44px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={13} style={{
        position: "absolute",
        left: "664.32px",
        top: "211.2px",
        width: "564.48px",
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
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#DDEEEE"
          }}>{"Access Control (AC) \u2014 kernel-level identity binding per inference"}</span></p></div><div key={14} style={{
        position: "absolute",
        left: "652.8px",
        top: "277.44px",
        width: "4.8px",
        height: "13.44px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={15} style={{
        position: "absolute",
        left: "664.32px",
        top: "273.6px",
        width: "564.48px",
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
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#DDEEEE"
          }}>{"Audit & Accountability (AU) \u2014 HMAC-keyed, tamper-evident log chain"}</span></p></div><div key={16} style={{
        position: "absolute",
        left: "652.8px",
        top: "339.84px",
        width: "4.8px",
        height: "13.44px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={17} style={{
        position: "absolute",
        left: "664.32px",
        top: "336px",
        width: "564.48px",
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
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#DDEEEE"
          }}>{"Configuration Management (CM) \u2014 codebook version receipts"}</span></p></div><div key={18} style={{
        position: "absolute",
        left: "652.8px",
        top: "402.24px",
        width: "4.8px",
        height: "13.44px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={19} style={{
        position: "absolute",
        left: "664.32px",
        top: "398.4px",
        width: "564.48px",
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
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#DDEEEE"
          }}>{"Incident Response (IR) \u2014 CRTA chain provides forensic replay"}</span></p></div><div key={20} style={{
        position: "absolute",
        left: "652.8px",
        top: "464.64px",
        width: "4.8px",
        height: "13.44px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={21} style={{
        position: "absolute",
        left: "664.32px",
        top: "460.8px",
        width: "564.48px",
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
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#DDEEEE"
          }}>{"Risk Assessment (RA) \u2014 110 formal-property proofs on file"}</span></p></div><div key={22} style={{
        position: "absolute",
        left: "652.8px",
        top: "527.04px",
        width: "4.8px",
        height: "13.44px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={23} style={{
        position: "absolute",
        left: "664.32px",
        top: "523.2px",
        width: "564.48px",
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
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#DDEEEE"
          }}>{"System & Comms Protection (SC) \u2014 hash-agile CNSA 2.0 ready"}</span></p></div><div key={24} style={{
        position: "absolute",
        left: "652.8px",
        top: "595.2px",
        width: "576px",
        height: "38.4px",
        boxSizing: "border-box",
        backgroundColor: "#081828",
        border: "1px solid #4F7FFF"
      }} /><div key={25} style={{
        position: "absolute",
        left: "652.8px",
        top: "597.12px",
        width: "576px",
        height: "32.64px",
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
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#4F7FFF"
          }}>{"gpcybersecurity.com \u2014 the DIB compliance portal for all of the above."}</span></p></div><div key={26} style={{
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
          fontSize: "calc(11pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(11pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#445566"
          }}>{"CONFIDENTIAL \u2014 GUARDIAN POSSE LLC \u2014 2026"}</span></p></div><div key={27} style={{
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
          fontSize: "calc(11pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(11pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#445566"
          }}>{"11 / 20"}</span></p></div><img key={28} src={img_1} alt="guardian-posse-logo.png" style={{
        position: "absolute",
        left: "26.88px",
        top: "15.36px",
        width: "30.72px",
        height: "30.72px",
        boxSizing: "border-box",
        objectFit: "fill"
      }} /></div></div>;
};
export default Slide11;
