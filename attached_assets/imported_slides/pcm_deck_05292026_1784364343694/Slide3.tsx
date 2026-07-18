import React, { useState, useEffect, useRef } from "react";
const Slide3: React.FC = () => {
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
  return <div id="slide-3" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-3" style={{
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
          }}>{"02 \xB7 THE PROBLEM"}</span></p></div><div key={3} style={{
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
        ["--pptx-font-scale"]: "0.482",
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
          }}>{"Today\u2019s AI is hitting an operating ceiling"}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "62.4px",
        top: "144px",
        width: "960.87px",
        height: "36.48px",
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
          }}>{"The issue is not model size alone. It is whether AI can learn, remember, refuse, and run where the work happens."}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "72px",
        top: "209.28px",
        width: "360px",
        height: "216px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #D8DFEB",
        borderRadius: "7.68px"
      }} /><div key={6} style={{
        position: "absolute",
        left: "89.28px",
        top: "224.64px",
        width: "325.44px",
        height: "28.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        ["--pptx-font-scale"]: "0.529",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#131B2D"
          }}>{"Reasoning fails at the boundary"}</span></p></div><div key={7} style={{
        position: "absolute",
        left: "89.28px",
        top: "266.23px",
        width: "325.44px",
        height: "108.83px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.04px 0.04px 0.04px 0.04px",
        ["--pptx-font-scale"]: "0.938",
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
          }}>{"LLMs can generate confident answers when knowledge runs out. Bigger models change the failure mode; they do not create durable cognition."}</span></p></div><div key={8} style={{
        position: "absolute",
        left: "460.8px",
        top: "209.28px",
        width: "360px",
        height: "216px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #D8DFEB",
        borderRadius: "7.68px"
      }} /><div key={9} style={{
        position: "absolute",
        left: "478.08px",
        top: "224.64px",
        width: "325.44px",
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
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#131B2D"
          }}>{"Edge AI remains shallow"}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "478.08px",
        top: "266.23px",
        width: "325.44px",
        height: "108.83px",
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
          }}>{"Small models can run on devices, but they generally cannot reason deeply, learn after deployment, or share lessons across a fleet."}</span></p></div><div key={11} style={{
        position: "absolute",
        left: "849.6px",
        top: "209.28px",
        width: "360px",
        height: "216px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #D8DFEB",
        borderRadius: "7.68px"
      }} /><div key={12} style={{
        position: "absolute",
        left: "866.88px",
        top: "224.64px",
        width: "325.44px",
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
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#131B2D"
          }}>{"Retraining is the tax"}</span></p></div><div key={13} style={{
        position: "absolute",
        left: "866.88px",
        top: "266.23px",
        width: "325.44px",
        height: "108.83px",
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
          }}>{"New behaviors usually require retraining or fine-tuning. That creates cost, delay, data exposure, and operational friction."}</span></p></div><div key={14} style={{
        position: "absolute",
        left: "120px",
        top: "494.4px",
        width: "1036.8px",
        height: "78.72px",
        boxSizing: "border-box",
        backgroundColor: "#131B2D",
        border: "1.33px solid #131B2D",
        borderRadius: "7.68px"
      }} /><div key={15} style={{
        position: "absolute",
        left: "148.8px",
        top: "520.32px",
        width: "979.2px",
        height: "24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        ["--pptx-font-scale"]: "0.85",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "0.96",
          fontSize: "calc(21pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(21pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"PCM is built for the missing capability: persistent cognition from edge to core."}</span></p></div><div key={16} style={{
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
          }}>{"3 / 17"}</span></p></div><div key={17} style={{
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
export default Slide3;
