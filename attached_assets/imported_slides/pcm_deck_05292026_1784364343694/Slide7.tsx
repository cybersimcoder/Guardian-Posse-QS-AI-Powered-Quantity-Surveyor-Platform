import React, { useState, useEffect, useRef } from "react";
const Slide7: React.FC = () => {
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
  return <div id="slide-7" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-7" style={{
      position: "absolute",
      width: "1280px",
      height: "720px",
      overflow: "hidden",
      transformOrigin: "top left",
      color: "#000000",
      backgroundColor: "#FFFFFF",
      transform: `scale(${layout.s})`,
      left: layout.x + "px",
      top: layout.y + "px"
    }}><div key={0} style={{
        position: "absolute",
        left: "0px",
        top: "0px",
        width: "1279.97px",
        height: "6.72px",
        boxSizing: "border-box",
        backgroundColor: "#4C74F4",
        border: "1.33px solid #4C74F4"
      }} /><div key={1} style={{
        position: "absolute",
        left: "0px",
        top: "6.72px",
        width: "1279.97px",
        height: "1.92px",
        boxSizing: "border-box",
        backgroundColor: "#5344C6",
        border: "1.33px solid #5344C6"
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
            color: "#4C74F4"
          }}>{"07 \xB7 WHY NOW"}</span></p></div><div key={3} style={{
        position: "absolute",
        left: "57.6px",
        top: "71.04px",
        width: "758.4px",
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
            color: "#131B2D"
          }}>{"The window is opening now"}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "72px",
        top: "201.6px",
        width: "556.8px",
        height: "120px",
        boxSizing: "border-box",
        backgroundColor: "#F4F7FF",
        border: "1.33px solid #CAD7FF",
        borderRadius: "7.68px"
      }} /><div key={5} style={{
        position: "absolute",
        left: "89.28px",
        top: "216.96px",
        width: "522.24px",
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
            color: "#131B2D"
          }}>{"Technical proof"}</span></p></div><div key={6} style={{
        position: "absolute",
        left: "89.28px",
        top: "254.4px",
        width: "522.24px",
        height: "52.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.04px 0.04px 0.04px 0.04px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#1C2628"
          }}>{"RI 1.0 demonstrated at NIWC Pacific in April 2026. Validated on physical hardware at approximately TRL 4."}</span></p></div><div key={7} style={{
        position: "absolute",
        left: "652.8px",
        top: "201.6px",
        width: "556.8px",
        height: "120px",
        boxSizing: "border-box",
        backgroundColor: "#F4F7FF",
        border: "1.33px solid #CAD7FF",
        borderRadius: "7.68px"
      }} /><div key={8} style={{
        position: "absolute",
        left: "670.08px",
        top: "216.96px",
        width: "522.24px",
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
            color: "#131B2D"
          }}>{"Partners live"}</span></p></div><div key={9} style={{
        position: "absolute",
        left: "670.08px",
        top: "254.4px",
        width: "547.37px",
        height: "52.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.04px 0.04px 0.04px 0.04px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(13.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(13.5pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#1C2628"
          }}>{"Ericsson; satellite partners Iridium and Viasat; chip partners NVIDIA and Intel; additional relationships including HPE and L3Harris."}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "72px",
        top: "350.4px",
        width: "556.8px",
        height: "120px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #D8DFEB",
        borderRadius: "7.68px"
      }} /><div key={11} style={{
        position: "absolute",
        left: "89.28px",
        top: "365.76px",
        width: "522.24px",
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
            color: "#131B2D"
          }}>{"Federal pipeline"}</span></p></div><div key={12} style={{
        position: "absolute",
        left: "89.28px",
        top: "403.2px",
        width: "522.24px",
        height: "52.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.04px 0.04px 0.04px 0.04px",
        ["--pptx-font-scale"]: "0.785",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#1C2628"
          }}>{"Active DARPA pursuit in the eight-figure range. Atombeam track record: eight DoD contracts and active programs."}</span></p></div><div key={13} style={{
        position: "absolute",
        left: "652.8px",
        top: "350.4px",
        width: "556.8px",
        height: "120px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #D8DFEB",
        borderRadius: "7.68px"
      }} /><div key={14} style={{
        position: "absolute",
        left: "670.08px",
        top: "365.76px",
        width: "522.24px",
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
            color: "#131B2D"
          }}>{"Market timing"}</span></p></div><div key={15} style={{
        position: "absolute",
        left: "670.08px",
        top: "403.2px",
        width: "522.24px",
        height: "52.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.04px 0.04px 0.04px 0.04px",
        ["--pptx-font-scale"]: "0.785",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#1C2628"
          }}>{"GPU scarcity, rising inference cost, and model-quality issues are forcing serious buyers to look beyond scale alone."}</span></p></div><div key={16} style={{
        position: "absolute",
        left: "80.8px",
        top: "536.64px",
        width: "1118.4px",
        height: "88.32px",
        boxSizing: "border-box",
        backgroundColor: "#131B2D",
        border: "1.33px solid #131B2D",
        borderRadius: "7.68px"
      }} /><div key={17} style={{
        position: "absolute",
        left: "109.6px",
        top: "567.36px",
        width: "1065.6px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        ["--pptx-font-scale"]: "0.775",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "0.96",
          fontSize: "calc(19pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(19pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"PCM is not another model. It is an architecture with IP, defense validation, and multiple commercialization paths."}</span></p></div><div key={18} style={{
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
          }}>{"7 / 17"}</span></p></div><div key={19} style={{
        position: "absolute",
        left: "1118.4px",
        top: "26.88px",
        width: "105.6px",
        height: "28.8px",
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
            color: "#10192F"
          }}>{"PCM"}</span></p></div></div></div>;
};
export default Slide7;
