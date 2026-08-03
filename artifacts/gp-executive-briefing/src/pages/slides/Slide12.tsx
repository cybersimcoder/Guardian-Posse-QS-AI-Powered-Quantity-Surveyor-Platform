import React, { useState, useEffect, useRef } from "react";
import img_1 from "../../assets/images/image_1.png";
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
        height: "393.05px",
        boxSizing: "border-box",
        backgroundColor: "#200810",
        border: "1px solid #FF5F5F"
      }} /><div key={7} style={{
        position: "absolute",
        left: "57.6px",
        top: "219.74px",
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
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"TRUMP'S TWIN QUANTUM DIRECTIVES (BY 2030 & 2031)"}</span></p></div><div key={8} style={{
        position: "absolute",
        left: "57.6px",
        top: "228.48px",
        width: "547.2px",
        height: "385.92px",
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
          fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"EO 14413 \u2014 National Quantum Initiative"}</span></p><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          marginTop: "1pt",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#AABBCC"
          }}>{"Updates national quantum strategy. Boosts domestic research, commercialization, and quantum workforce training."}</span></p><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          marginTop: "4pt",
          fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"EO 14412 \u2014 Securing Against Cryptographic Attacks"}</span></p><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          marginTop: "1pt",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#AABBCC"
          }}>{"Mandates federal migration to quantum-resistant (post-quantum) encryption across all federal systems and DIB."}</span></p><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          marginTop: "5pt",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            fontWeight: "700",
            color: "#00C8A0"
          }}>{"GUARDIAN POSSE STATUS: ALREADY POST QUANTUM COMPLIANT"}</span></p><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          marginTop: "1pt",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#AABBCC"
          }}>{"CNSA 2.0 SHA-384/512 hash-agile architecture (PCM-XL / HACR) \u2014 the exact standard mandated by EO 14412 \u2014 is live in the governance codec today"}</span></p></div><div key={9} style={{
        position: "absolute",
        left: "652.8px",
        top: "215.04px",
        width: "4.8px",
        height: "13.44px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={10} style={{
        position: "absolute",
        left: "664.32px",
        top: "204.48px",
        width: "585.6px",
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
            color: "#DDEEEE"
          }}>{"Access Control (AC) \u2014 kernel-level identity binding per inference"}</span></p></div><div key={11} style={{
        position: "absolute",
        left: "652.8px",
        top: "277.44px",
        width: "4.8px",
        height: "13.44px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={12} style={{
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
          }}>{"Audit & Accountability (AU) \u2014 HMAC-keyed, tamper-evident log chain"}</span></p></div><div key={13} style={{
        position: "absolute",
        left: "652.8px",
        top: "339.84px",
        width: "4.8px",
        height: "13.44px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={14} style={{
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
          }}>{"Configuration Management (CM) \u2014 codebook version receipts"}</span></p></div><div key={15} style={{
        position: "absolute",
        left: "652.8px",
        top: "402.24px",
        width: "4.8px",
        height: "13.44px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={16} style={{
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
          }}>{"Incident Response (IR) \u2014 CRTA chain provides forensic replay"}</span></p></div><div key={17} style={{
        position: "absolute",
        left: "652.8px",
        top: "464.64px",
        width: "4.8px",
        height: "13.44px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={18} style={{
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
          }}>{"Risk Assessment (RA) \u2014 110 formal-property proofs on file"}</span></p></div><div key={19} style={{
        position: "absolute",
        left: "652.8px",
        top: "527.04px",
        width: "4.8px",
        height: "13.44px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={20} style={{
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
          }}>{"System & Comms Protection (SC) \u2014 hash-agile CNSA 2.0 ready"}</span></p></div><div key={21} style={{
        position: "absolute",
        left: "652.8px",
        top: "595.2px",
        width: "576px",
        height: "38.4px",
        boxSizing: "border-box",
        backgroundColor: "#081828",
        border: "1px solid #4F7FFF"
      }} /><div key={22} style={{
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
          }}>{"gpcybersecurity.com \u2014 the DIB compliance portal for all of the above."}</span></p></div><div key={23} style={{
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
          }}>{"12 / 20"}</span></p></div><img key={24} src={img_1} alt="guardian-posse-logo.png" style={{
        position: "absolute",
        left: "26.88px",
        top: "15.36px",
        width: "30.72px",
        height: "30.72px",
        boxSizing: "border-box",
        objectFit: "fill"
      }} /><div key={25} style={{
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
          }}>{"CONFIDENTIAL \u2014 GUARDIAN POSSE LLC \u2014 2026"}</span></p></div></div></div>;
};
export default Slide12;
