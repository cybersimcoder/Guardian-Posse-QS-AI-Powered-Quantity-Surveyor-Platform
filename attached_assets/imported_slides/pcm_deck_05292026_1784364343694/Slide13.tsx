import React, { useState, useEffect, useRef } from "react";
const Slide13: React.FC = () => {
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
  return <div id="slide-13" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-13" style={{
      position: "absolute",
      width: "1280px",
      height: "720px",
      overflow: "hidden",
      transformOrigin: "top left",
      color: "#FFFFFF",
      backgroundColor: "#0A1024",
      transform: `scale(${layout.s})`,
      left: layout.x + "px",
      top: layout.y + "px"
    }}><div key={0} style={{
        position: "absolute",
        left: "825.6px",
        top: "24px",
        width: "345.6px",
        height: "4.8px",
        boxSizing: "border-box",
        backgroundColor: "rgba(76, 116, 244, 0.6)",
        border: "1.33px solid rgba(76, 116, 244, 0)"
      }} /><div key={1} style={{
        position: "absolute",
        left: "825.6px",
        top: "52.8px",
        width: "307.2px",
        height: "4.8px",
        boxSizing: "border-box",
        backgroundColor: "rgba(83, 68, 198, 0.55)",
        border: "1.33px solid rgba(83, 68, 198, 0)"
      }} /><div key={2} style={{
        position: "absolute",
        left: "57.6px",
        top: "34.56px",
        width: "595.2px",
        height: "24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#DDE7FF"
          }}>{"13 \xB7 BUILT ON ATOMBEAM"}</span></p></div><div key={3} style={{
        position: "absolute",
        left: "57.6px",
        top: "71.04px",
        width: "883.2px",
        height: "43.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        ["--pptx-font-scale"]: "0.964",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.08",
          fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Deep-tech base, not a clean-sheet startup"}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "76.8px",
        top: "192.96px",
        width: "259.2px",
        height: "111.36px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.1)",
        border: "1.33px solid rgba(255, 255, 255, 0.25)",
        borderRadius: "7.68px"
      }} /><div key={5} style={{
        position: "absolute",
        left: "94.08px",
        top: "207.36px",
        width: "224.64px",
        height: "46.08px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(48pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(48pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"258"}</span></p></div><div key={6} style={{
        position: "absolute",
        left: "94.08px",
        top: "260.16px",
        width: "224.64px",
        height: "32.64px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#BFD1FF"
          }}>{"PCM patents"}</span></p></div><div key={7} style={{
        position: "absolute",
        left: "364.8px",
        top: "192.96px",
        width: "259.2px",
        height: "111.36px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.1)",
        border: "1.33px solid rgba(255, 255, 255, 0.25)",
        borderRadius: "7.68px"
      }} /><div key={8} style={{
        position: "absolute",
        left: "382.08px",
        top: "207.36px",
        width: "224.64px",
        height: "46.08px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(48pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(48pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"8"}</span></p></div><div key={9} style={{
        position: "absolute",
        left: "382.08px",
        top: "260.16px",
        width: "224.64px",
        height: "32.64px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#BFD1FF"
          }}>{"Atombeam DoD contracts"}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "652.8px",
        top: "192.96px",
        width: "259.2px",
        height: "111.36px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.1)",
        border: "1.33px solid rgba(255, 255, 255, 0.25)",
        borderRadius: "7.68px"
      }} /><div key={11} style={{
        position: "absolute",
        left: "670.08px",
        top: "207.36px",
        width: "224.64px",
        height: "46.08px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(48pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(48pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"7"}</span></p></div><div key={12} style={{
        position: "absolute",
        left: "670.08px",
        top: "260.16px",
        width: "224.64px",
        height: "32.64px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#BFD1FF"
          }}>{"Commercial partners"}</span></p></div><div key={13} style={{
        position: "absolute",
        left: "940.8px",
        top: "192.96px",
        width: "259.2px",
        height: "111.36px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.1)",
        border: "1.33px solid rgba(255, 255, 255, 0.25)",
        borderRadius: "7.68px"
      }} /><div key={14} style={{
        position: "absolute",
        left: "958.08px",
        top: "207.36px",
        width: "224.64px",
        height: "46.08px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(48pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(48pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"585"}</span></p></div><div key={15} style={{
        position: "absolute",
        left: "958.08px",
        top: "260.16px",
        width: "224.64px",
        height: "32.64px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#BFD1FF"
          }}>{"Total Atombeam IP portfolio"}</span></p></div><div key={16} style={{
        position: "absolute",
        left: "93.12px",
        top: "367.68px",
        width: "518.4px",
        height: "129.6px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.1)",
        border: "1.33px solid rgba(255, 255, 255, 0.25)",
        borderRadius: "7.68px"
      }} /><div key={17} style={{
        position: "absolute",
        left: "110.4px",
        top: "383.04px",
        width: "483.84px",
        height: "28.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Financial audit"}</span></p></div><div key={18} style={{
        position: "absolute",
        left: "110.4px",
        top: "420.48px",
        width: "483.84px",
        height: "62.4px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.04px 0.04px 0.04px 0.04px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(13.6pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(13.6pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#DDE7FF"
          }}>{"FORVIS Mazars Atombeam parent audit; 1-K filed with SEC under Regulation A+. Audited statements available."}</span></p></div><div key={19} style={{
        position: "absolute",
        left: "664.32px",
        top: "367.68px",
        width: "518.4px",
        height: "129.6px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.1)",
        border: "1.33px solid rgba(255, 255, 255, 0.25)",
        borderRadius: "7.68px"
      }} /><div key={20} style={{
        position: "absolute",
        left: "681.6px",
        top: "383.04px",
        width: "483.84px",
        height: "28.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Security audit"}</span></p></div><div key={21} style={{
        position: "absolute",
        left: "681.6px",
        top: "420.48px",
        width: "483.84px",
        height: "62.4px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.04px 0.04px 0.04px 0.04px",
        ["--pptx-font-scale"]: "0.955",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.08",
          fontSize: "calc(13.6pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(13.6pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#DDE7FF"
          }}>{"TrustFoundry application penetration test of Atombeam Neurpac product: zero critical, zero high, zero medium findings."}</span></p></div><div key={22} style={{
        position: "absolute",
        left: "120px",
        top: "585.6px",
        width: "1036.8px",
        height: "23.04px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        ["--pptx-font-scale"]: "0.925",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "0.96",
          fontSize: "calc(18pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(18pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"PCM builds on Atombeam\u2019s IP discipline, federal execution history, and partner access."}</span></p></div><div key={23} style={{
        position: "absolute",
        left: "1198.4px",
        top: "691.2px",
        width: "67.2px",
        height: "15.36px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "4.8px 9.6px 4.8px 9.6px",
        whiteSpace: "nowrap",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#667085"
          }}>{"13 / 17"}</span></p></div><div key={24} style={{
        position: "absolute",
        left: "1118.4px",
        top: "26.88px",
        width: "105.6px",
        height: "25.85px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#ffffff"
          }}>{"PCM"}</span></p></div></div></div>;
};
export default Slide13;
