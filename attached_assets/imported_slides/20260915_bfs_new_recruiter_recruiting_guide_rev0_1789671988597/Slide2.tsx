import React, { useState, useEffect, useRef } from "react";
const Slide2: React.FC = () => {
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
  return <div id="slide-2" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-2" style={{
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
          }}>{"Principles of good recruiting at BFS"}</span></p></div><div key={2} style={{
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
          }}>{"1. Start from the req \u2014 know the role, site, clearance (if any), and what you can say about pay before you contact anyone."}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"2. Quality over volume \u2014 a few dozen well-tracked people beat thousands of cold rows."}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"3. One person, one row, one recruiter owner \u2014 no double-pinging."}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"4. Short, multi-channel asks \u2014 warm intro when you can, then email, LinkedIn, call; about three touches max, then park."}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"5. Segment every send \u2014 shortlist for this req; never blast the whole list."}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"6. Log every touch the same day \u2014 status, last contact, next action, due date."}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"7. Protect the list \u2014 one controlled folder; no SSNs or investigation details in notes."}</span></p><p style={{
          lineHeight: "1.2",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"8. Clearance is a field, not the whole job \u2014 recruit PC, planners, estimators, ops, and admin with the same discipline."}</span></p></div></div></div>;
};
export default Slide2;
