import React, { useState, useEffect, useRef } from "react";
const Slide16: React.FC = () => {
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
  return <div id="slide-16" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-16" style={{
      position: "absolute",
      width: "1280px",
      height: "720px",
      overflow: "hidden",
      transformOrigin: "top left",
      color: "#FFFFFF",
      backgroundColor: "#131B2D",
      transform: `scale(${layout.s})`,
      left: layout.x + "px",
      top: layout.y + "px"
    }}><div key={0} style={{
        position: "absolute",
        left: "883.2px",
        top: "24px",
        width: "297.6px",
        height: "4.8px",
        boxSizing: "border-box",
        backgroundColor: "rgba(51, 212, 255, 0.45)",
        border: "1.33px solid rgba(51, 212, 255, 0)"
      }} /><div key={1} style={{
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
          }}>{"APPENDIX \xB7 TECHNICAL Q&A"}</span></p></div><div key={2} style={{
        position: "absolute",
        left: "57.6px",
        top: "71.04px",
        width: "921.6px",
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
          }}>{"Technical Q&A"}</span></p></div><div key={3} style={{
        position: "absolute",
        left: "62.4px",
        top: "144px",
        width: "931.2px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.07px 0.07px 0.07px 0.07px",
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
            color: "#DDE7FF"
          }}>{"Three questions a deep technical reviewer is likely to ask."}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "72px",
        top: "206.4px",
        width: "360px",
        height: "257.28px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.1)",
        border: "1.33px solid rgba(255, 255, 255, 0.25)",
        borderRadius: "9.8px"
      }} /><div key={5} style={{
        position: "absolute",
        left: "89.28px",
        top: "221.76px",
        width: "325.44px",
        height: "47.61px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        ["--pptx-font-scale"]: "0.925",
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
            color: "#FFFFFF"
          }}>{"How does PCM reduce hallucination?"}</span></p></div><div key={6} style={{
        position: "absolute",
        left: "89.28px",
        top: "291.84px",
        width: "325.44px",
        height: "134.4px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.04px 0.04px 0.04px 0.04px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(13.9pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(13.9pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#DDE7FF"
          }}>{"Three independent governance gates check each output before commit. When the manifold lacks confident structure, PCM returns \u201CI don\u2019t know\u201D or flags as provisional rather than fabricating."}</span></p></div><div key={7} style={{
        position: "absolute",
        left: "460.8px",
        top: "206.4px",
        width: "360px",
        height: "257.28px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.1)",
        border: "1.33px solid rgba(255, 255, 255, 0.25)",
        borderRadius: "9.8px"
      }} /><div key={8} style={{
        position: "absolute",
        left: "478.08px",
        top: "221.76px",
        width: "325.44px",
        height: "47.61px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        ["--pptx-font-scale"]: "0.925",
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
            color: "#FFFFFF"
          }}>{"What is stored in the cognitive manifold?"}</span></p></div><div key={9} style={{
        position: "absolute",
        left: "478.08px",
        top: "291.84px",
        width: "325.44px",
        height: "134.4px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.04px 0.04px 0.04px 0.04px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(13.9pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(13.9pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#DDE7FF"
          }}>{"Geometric structure indexed by mathematical processes \u2014 not raw text or files. Roughly 10\u201350 KB per learned pattern. Knowledge accrues structurally; updates do not require retraining."}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "849.6px",
        top: "206.4px",
        width: "360px",
        height: "257.28px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.1)",
        border: "1.33px solid rgba(255, 255, 255, 0.25)",
        borderRadius: "9.8px"
      }} /><div key={11} style={{
        position: "absolute",
        left: "866.88px",
        top: "221.76px",
        width: "325.44px",
        height: "47.61px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        ["--pptx-font-scale"]: "0.925",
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
            color: "#FFFFFF"
          }}>{"How does PCM avoid stale or incorrect memories?"}</span></p></div><div key={12} style={{
        position: "absolute",
        left: "866.88px",
        top: "291.84px",
        width: "325.44px",
        height: "134.4px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.04px 0.04px 0.04px 0.04px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(13.9pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(13.9pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#DDE7FF"
          }}>{"Curvature flows decay paths not reinforced by use. Conflicting evidence triggers reconciliation gates. Regions can be invalidated explicitly by the operator."}</span></p></div><div key={13} style={{
        position: "absolute",
        left: "107.2px",
        top: "517.31px",
        width: "1065.6px",
        height: "76.8px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.92)",
        border: "1.33px solid rgba(255, 255, 255, 0.3)",
        borderRadius: "7.68px"
      }} /><div key={14} style={{
        position: "absolute",
        left: "327.72px",
        top: "548.73px",
        width: "624.56px",
        height: "21.82px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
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
            fontWeight: "700"
          }}>{"Detailed technical FAQ available on request under NDA. All numbered metrics in this section are demonstrated in prototype, not field-validated."}</span></p></div><div key={15} style={{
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
          }}>{"16 / 17"}</span></p></div><div key={16} style={{
        position: "absolute",
        left: "1118.4px",
        top: "33.63px",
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
export default Slide16;
