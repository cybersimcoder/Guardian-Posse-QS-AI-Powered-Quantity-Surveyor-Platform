import React, { useState, useEffect, useRef } from "react";
import img_1 from "../../assets/images/image_1.png";
const Slide8: React.FC = () => {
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
  return <div id="slide-8" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-8" style={{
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
        width: "249.6px",
        height: "31.68px",
        boxSizing: "border-box",
        backgroundColor: "#06192D",
        border: "1px solid #7C6BF0",
        borderRadius: "7.31px",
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
            color: "#7C6BF0"
          }}>{"VERIGATE V3"}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "38.4px",
        top: "105.6px",
        width: "499.2px",
        height: "144px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.32",
          fontSize: "calc(29pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(29pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Fails Closed."}</span></p><p style={{
          textAlign: "left",
          lineHeight: "1.32",
          fontSize: "calc(29pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(29pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Re-derives. Never trusts."}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "38.4px",
        top: "264px",
        width: "499.2px",
        height: "57.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.62",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#99AABB"
          }}>{"VeriGate independently re-derives AI output identity from every inference. No device, operator, or vendor needs to be trusted."}</span></p></div><div key={6} style={{
        position: "absolute",
        left: "38.4px",
        top: "367.68px",
        width: "508.8px",
        height: "160.32px",
        boxSizing: "border-box",
        backgroundColor: "#12082A",
        border: "1px solid #7C6BF0"
      }} /><div key={7} style={{
        position: "absolute",
        left: "52.8px",
        top: "380.16px",
        width: "480px",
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
            color: "#7C6BF0"
          }}>{"FAIL-CLOSED GUARANTEE"}</span></p></div><div key={8} style={{
        position: "absolute",
        left: "48px",
        top: "434.35px",
        width: "480px",
        height: "76.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.62",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#99AABB"
          }}>{"Any broken link in the chain produces a hard FAIL \u2014 not a warning, not a flag. The system stops. This is non-negotiable in critical infrastructure."}</span></p></div><div key={9} style={{
        position: "absolute",
        left: "566.4px",
        top: "69.12px",
        width: "672px",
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
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#7C6BF0"
          }}>{"FIVE EVIDENCE FAMILIES"}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "566.4px",
        top: "105.6px",
        width: "681.6px",
        height: "94.08px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #1A1030"
      }} /><div key={11} style={{
        position: "absolute",
        left: "566.4px",
        top: "105.6px",
        width: "5.76px",
        height: "94.08px",
        boxSizing: "border-box",
        backgroundColor: "#7C6BF0",
        border: "1.33px solid #7C6BF0"
      }} /><div key={12} style={{
        position: "absolute",
        left: "580.8px",
        top: "113.28px",
        width: "76.8px",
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
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#7C6BF0"
          }}>{"FAM-A"}</span></p></div><div key={13} style={{
        position: "absolute",
        left: "662.4px",
        top: "109.44px",
        width: "566.4px",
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
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Codec Lossless Allowlist"}</span></p></div><div key={14} style={{
        position: "absolute",
        left: "580.8px",
        top: "144px",
        width: "657.6px",
        height: "49.92px",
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
          }}>{"Confirms every compression operation was pre-approved. Silent codec substitution fails immediately."}</span></p></div><div key={15} style={{
        position: "absolute",
        left: "566.4px",
        top: "211.2px",
        width: "681.6px",
        height: "94.08px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #1A1030"
      }} /><div key={16} style={{
        position: "absolute",
        left: "566.4px",
        top: "211.2px",
        width: "5.76px",
        height: "94.08px",
        boxSizing: "border-box",
        backgroundColor: "#7C6BF0",
        border: "1.33px solid #7C6BF0"
      }} /><div key={17} style={{
        position: "absolute",
        left: "580.8px",
        top: "218.88px",
        width: "76.8px",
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
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#7C6BF0"
          }}>{"FAM-B"}</span></p></div><div key={18} style={{
        position: "absolute",
        left: "662.4px",
        top: "215.04px",
        width: "566.4px",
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
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"GOP Merkle Commitment"}</span></p></div><div key={19} style={{
        position: "absolute",
        left: "580.8px",
        top: "249.6px",
        width: "657.6px",
        height: "49.92px",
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
          }}>{"Merkle tree over group-of-pictures \u2014 detects any inserted, dropped, or reordered frame."}</span></p></div><div key={20} style={{
        position: "absolute",
        left: "566.4px",
        top: "316.8px",
        width: "681.6px",
        height: "94.08px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #1A1030"
      }} /><div key={21} style={{
        position: "absolute",
        left: "566.4px",
        top: "316.8px",
        width: "5.76px",
        height: "94.08px",
        boxSizing: "border-box",
        backgroundColor: "#7C6BF0",
        border: "1.33px solid #7C6BF0"
      }} /><div key={22} style={{
        position: "absolute",
        left: "580.8px",
        top: "324.48px",
        width: "76.8px",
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
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#7C6BF0"
          }}>{"FAM-C"}</span></p></div><div key={23} style={{
        position: "absolute",
        left: "662.4px",
        top: "320.64px",
        width: "566.4px",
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
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Temporal pHash Chain"}</span></p></div><div key={24} style={{
        position: "absolute",
        left: "580.8px",
        top: "355.2px",
        width: "657.6px",
        height: "49.92px",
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
          }}>{"Perceptual hash chain across frames \u2014 detects visual substitution even when raw bytes appear valid."}</span></p></div><div key={25} style={{
        position: "absolute",
        left: "566.4px",
        top: "422.4px",
        width: "681.6px",
        height: "94.08px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #1A1030"
      }} /><div key={26} style={{
        position: "absolute",
        left: "566.4px",
        top: "422.4px",
        width: "5.76px",
        height: "94.08px",
        boxSizing: "border-box",
        backgroundColor: "#7C6BF0",
        border: "1.33px solid #7C6BF0"
      }} /><div key={27} style={{
        position: "absolute",
        left: "580.8px",
        top: "430.08px",
        width: "76.8px",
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
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#7C6BF0"
          }}>{"FAM-D"}</span></p></div><div key={28} style={{
        position: "absolute",
        left: "662.4px",
        top: "426.24px",
        width: "566.4px",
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
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Frame Sequence Gap Detection"}</span></p></div><div key={29} style={{
        position: "absolute",
        left: "580.8px",
        top: "460.8px",
        width: "657.6px",
        height: "49.92px",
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
          }}>{"Proves session boundaries are gap-free (Gap A). Every gap is a provable forensic event."}</span></p></div><div key={30} style={{
        position: "absolute",
        left: "566.4px",
        top: "528px",
        width: "681.6px",
        height: "94.08px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #1A1030"
      }} /><div key={31} style={{
        position: "absolute",
        left: "566.4px",
        top: "528px",
        width: "5.76px",
        height: "94.08px",
        boxSizing: "border-box",
        backgroundColor: "#7C6BF0",
        border: "1.33px solid #7C6BF0"
      }} /><div key={32} style={{
        position: "absolute",
        left: "580.8px",
        top: "535.68px",
        width: "76.8px",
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
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#7C6BF0"
          }}>{"FAM-E"}</span></p></div><div key={33} style={{
        position: "absolute",
        left: "662.4px",
        top: "531.84px",
        width: "566.4px",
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
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"CRTA Iterative Frame-Tag Chain"}</span></p></div><div key={34} style={{
        position: "absolute",
        left: "580.8px",
        top: "566.4px",
        width: "657.6px",
        height: "49.92px",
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
          }}>{"HMAC chain over every frame's codebook binding. The primary tamper-evidence spine. Re-derivable by any auditor."}</span></p></div><div key={35} style={{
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
          }}>{"CONFIDENTIAL \u2014 GUARDIAN POSSE LLC \u2014 2026"}</span></p></div><div key={36} style={{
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
          }}>{"08 / 20"}</span></p></div><img key={37} src={img_1} alt="guardian-posse-logo.png" style={{
        position: "absolute",
        left: "26.88px",
        top: "15.36px",
        width: "30.72px",
        height: "30.72px",
        boxSizing: "border-box",
        objectFit: "fill"
      }} /></div></div>;
};
export default Slide8;
