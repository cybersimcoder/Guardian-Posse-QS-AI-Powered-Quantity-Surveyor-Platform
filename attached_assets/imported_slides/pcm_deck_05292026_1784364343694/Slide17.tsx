import React, { useState, useEffect, useRef } from "react";
const Slide17: React.FC = () => {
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
  return <div id="slide-17" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-17" style={{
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
        left: "0px",
        top: "0px",
        width: "1279.97px",
        height: "720px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF"
      }} /><div key={1} style={{
        position: "absolute",
        left: "52.8px",
        top: "33.6px",
        width: "432px",
        height: "24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#4C74F4"
          }}>{"APPENDIX \xB7 STRATEGIC Q&A"}</span></p></div><div key={2} style={{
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
          }}>{"PCM"}</span></p></div><div key={3} style={{
        position: "absolute",
        left: "52.8px",
        top: "76.8px",
        width: "710.4px",
        height: "72px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(30pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(30pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos Display', sans-serif",
            fontWeight: "700",
            color: "#10192F"
          }}>{"Strategic Q&A"}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "54.72px",
        top: "137.19px",
        width: "758.4px",
        height: "22.62px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5B657B"
          }}>{"The three strategic questions reviewers "}</span><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5B657B"
          }}>{"may "}</span><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5B657B"
          }}>{"ask after the technical review."}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "81.6px",
        top: "187.2px",
        width: "1118.4px",
        height: "100.8px",
        boxSizing: "border-box",
        backgroundColor: "#F8FAFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "16.8px"
      }} /><div key={6} style={{
        position: "absolute",
        left: "107.52px",
        top: "204.48px",
        width: "326.4px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#10192F"
          }}>{"Does PCM require retraining the LLM?"}</span></p></div><div key={7} style={{
        position: "absolute",
        left: "456px",
        top: "214.92px",
        width: "700.8px",
        height: "45.24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#5B657B"
          }}>{"No. PCM is an inference-layer overlay. The LLM stays static. PCM intercepts on hit, routes to the LLM on miss, and absorbs validated responses into the manifold."}</span></p></div><div key={8} style={{
        position: "absolute",
        left: "81.6px",
        top: "331.2px",
        width: "1118.4px",
        height: "100.8px",
        boxSizing: "border-box",
        backgroundColor: "#F8FAFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "16.8px"
      }} /><div key={9} style={{
        position: "absolute",
        left: "107.52px",
        top: "348.48px",
        width: "326.4px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#10192F"
          }}>{"Why can\u2019t Microsoft, Google, OpenAI, or NVIDIA copy this?"}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "456px",
        top: "348.48px",
        width: "700.8px",
        height: "67.86px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#5B657B"
          }}>{"They can pursue adjacent work, but PCM starts with 258 PCM-specific filings, working prototype behavior, and eight years of Atombeam IP prosecution discipline. The moat is architecture, implementation path, and patent position."}</span></p></div><div key={11} style={{
        position: "absolute",
        left: "81.6px",
        top: "475.2px",
        width: "1118.4px",
        height: "100.8px",
        boxSizing: "border-box",
        backgroundColor: "#F8FAFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "16.8px"
      }} /><div key={12} style={{
        position: "absolute",
        left: "107.52px",
        top: "492.48px",
        width: "326.4px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#10192F"
          }}>{"What is the first commercial use case?"}</span></p></div><div key={13} style={{
        position: "absolute",
        left: "456px",
        top: "502.98px",
        width: "730.91px",
        height: "45.24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#5B657B"
          }}>{"Phase 1: defense edge and high-volume enterprise overlay. Phase 2: robotics edge silicon. Phase 3: federation SaaS. Defense traction is the unlock; enterprise is the scale."}</span></p></div><div key={14} style={{
        position: "absolute",
        left: "86.4px",
        top: "633.6px",
        width: "940.8px",
        height: "24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#5B657B"
          }}>{"Detailed technical FAQ and IP overview available on request."}</span></p></div><div key={15} style={{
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
          }}>{"17 / 17"}</span></p></div></div></div>;
};
export default Slide17;
