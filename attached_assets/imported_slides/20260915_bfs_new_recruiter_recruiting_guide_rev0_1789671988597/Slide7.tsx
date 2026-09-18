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
      const s = Math.min(w / 1279.97, h / 720);
      setLayout({
        s,
        x: (w - 1279.97 * s) / 2,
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
      width: "1279.97px",
      height: "720px",
      overflow: "hidden",
      transformOrigin: "top left",
      color: "#000000",
      backgroundColor: "#ffffff",
      transform: `scale(${layout.s})`,
      left: layout.x + "px",
      top: layout.y + "px"
    }}><div key={0} style={{
        position: "absolute",
        left: "0px",
        top: "0px",
        width: "1279.97px",
        height: "100.8px",
        boxSizing: "border-box",
        backgroundColor: "#1F4E79"
      }} /><div key={1} style={{
        position: "absolute",
        left: "43.2px",
        top: "26.88px",
        width: "1190.4px",
        height: "57.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "4.8px 9.6px 4.8px 9.6px",
        whiteSpace: "nowrap",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(26pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(26pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Companion Excel workbook"}</span></p></div><div key={2} style={{
        position: "absolute",
        left: "48px",
        top: "124.8px",
        width: "1171.2px",
        height: "556.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"File: 20260915_BFS_New_Recruiter_Recruiting_DB_rev0.xlsx"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(18pt * var(--pptx-font-scale, 1))"
          }}>{"\xA0"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Instructions \u2014 how to use the workbook"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Key_Fields \u2014 every header with meaning and populate guidance (matches this deck)"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Example_Candidates \u2014 5 yellow EXAMPLE rows seeded from prior Project Controls and Q-cleared lists"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Candidates \u2014 blank sheet for live recruiting"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Recruiting_Statuses \u2014 allowed status values"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Recruiting_Principles \u2014 methodology notes in one place"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(18pt * var(--pptx-font-scale, 1))"
          }}>{"\xA0"}</span></p><p style={{
          lineHeight: "1.2",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Example rows are training only \u2014 not live outreach authorization, and Q notes are public self-statements only."}</span></p></div></div></div>;
};
export default Slide7;
