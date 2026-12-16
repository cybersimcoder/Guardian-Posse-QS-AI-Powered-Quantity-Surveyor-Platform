import React, { useState, useEffect, useRef } from "react";
const Slide5: React.FC = () => {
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
  return <div id="slide-5" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-5" style={{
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
          }}>{"Methodology \u2014 how to recruit with this list"}</span></p></div><div key={2} style={{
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
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Step 1 \u2014 Know the req. Build or get a JD one-pager (role, site, clearance if any, pay band you may share, start)."}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Step 2 \u2014 Build or filter the list. Referrals first; then LinkedIn / boards / prior applicants. One row per person."}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Step 3 \u2014 Shortlist. Pull only people who fit this req (tags + roles + geo). Usually dozens, not hundreds."}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Step 4 \u2014 First touch. Prefer warm intro. Else: 4\u20135 line email + LinkedIn same day. Who you are, role + site, why them, one question."}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Step 5 \u2014 Follow the sequence. One bump ~day 4. Then Parked with a revive date. Log every touch."}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Step 6 \u2014 Advance. Replied \u2192 screen \u2192 submit. Update Status the same day. One Owner throughout."}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(18pt * var(--pptx-font-scale, 1))"
          }}>{"\xA0"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Cleared roles: lean harder on warm intros and cleared job boards \u2014 same tracking fields, different channel mix."}</span></p><p style={{
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Uncleared roles: same process; Clearance = None or Unknown until you know."}</span></p></div></div></div>;
};
export default Slide5;
