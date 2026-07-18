import React, { useState, useEffect, useRef } from "react";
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
          }}>{"08 \xB7 COMMERCIAL PATH"}</span></p></div><div key={3} style={{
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
          }}>{"Overlay first. Standalone at the edge."}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "62.4px",
        top: "144px",
        width: "940.8px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.07px 0.07px 0.07px 0.07px",
        ["--pptx-font-scale"]: "0.85",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.08",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5A6477"
          }}>{"Same architecture, different substrates: software overlay, edge modules, command systems, and silicon IP."}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "78.11px",
        top: "230.4px",
        width: "532.8px",
        height: "235.2px",
        boxSizing: "border-box",
        backgroundColor: "#F4F7FF",
        border: "1.33px solid #CAD7FF",
        borderRadius: "7.68px"
      }} /><div key={6} style={{
        position: "absolute",
        left: "95.39px",
        top: "245.76px",
        width: "498.24px",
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
          fontSize: "calc(18pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(18pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#131B2D"
          }}>{"Overlay mode \xB7 commercial"}</span></p></div><div key={7} style={{
        position: "absolute",
        left: "95.39px",
        top: "310.56px",
        width: "498.24px",
        height: "116.16px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.04px 0.04px 0.04px 0.04px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(14.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14.5pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#1C2628"
          }}>{"PCM sits above GPT, Claude, Gemini, or Llama. It handles judgment and durable memory while the LLM handles language. Validated knowledge reduces future model calls. Active conversations with multiple large technology companies, including IBM."}</span></p></div><div key={8} style={{
        position: "absolute",
        left: "671.39px",
        top: "230.4px",
        width: "532.8px",
        height: "235.2px",
        boxSizing: "border-box",
        backgroundColor: "#F4F7FF",
        border: "1.33px solid #CAD7FF",
        borderRadius: "7.68px"
      }} /><div key={9} style={{
        position: "absolute",
        left: "688.67px",
        top: "245.76px",
        width: "498.24px",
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
          fontSize: "calc(18pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(18pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#131B2D"
          }}>{"Standalone mode \xB7 defense & edge"}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "688.67px",
        top: "310.56px",
        width: "498.24px",
        height: "116.16px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.04px 0.04px 0.04px 0.04px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(14.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14.5pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#1C2628"
          }}>{"PCM runs where cloud AI cannot: drones, robots, sensors, ships, and field systems. No cloud required for inference or learning. Fleet learning via small geometric updates."}</span></p></div><div key={11} style={{
        position: "absolute",
        left: "102.11px",
        top: "620.16px",
        width: "1075.2px",
        height: "24px",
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
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#131B2D"
          }}>{"Observed in RI 1.0: major efficiency gain vs. LLM baseline \xB7 no hallucinations observed on test corpus \xB7 <25 traces to learn a useful pattern"}</span></p></div><div key={12} style={{
        position: "absolute",
        left: "78.11px",
        top: "508.98px",
        width: "357.5px",
        height: "76.45px",
        boxSizing: "border-box",
        backgroundColor: "#4C74F4",
        borderRadius: "11.47px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "3.78px 9.6px 3.78px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"PCM Core"}</span></p><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#FFFFFF"
          }}>{"SoC IP \u2014 sensors and swarms"}</span></p></div><div key={13} style={{
        position: "absolute",
        left: "456.6px",
        top: "508.98px",
        width: "364.28px",
        height: "76.45px",
        boxSizing: "border-box",
        backgroundColor: "#5344C6",
        borderRadius: "11.47px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "3.78px 9.6px 3.78px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"PCM Edge"}</span><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#FFFFFF"
          }}>{" "}</span></p><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#FFFFFF"
          }}>{"Modules \u2014 drones, robots, vehicles"}</span></p></div><div key={14} style={{
        position: "absolute",
        left: "841.88px",
        top: "508.98px",
        width: "364.28px",
        height: "76.45px",
        boxSizing: "border-box",
        backgroundColor: "#10A37F",
        borderRadius: "11.47px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "3.78px 9.6px 3.78px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"PCM Command"}</span></p><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#FFFFFF"
          }}>{"Server-class \u2014 ships, hospitals, theater"}</span></p></div><div key={15} style={{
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
          }}>{"8 / 17"}</span></p></div><div key={16} style={{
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
export default Slide8;
