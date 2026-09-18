import React, { useState, useEffect, useRef } from "react";
const Slide4: React.FC = () => {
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
  return <div id="slide-4" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-4" style={{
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
          }}>{"How to populate the key fields"}</span></p></div><div key={2} style={{
        position: "absolute",
        left: "38.4px",
        top: "129.6px",
        width: "585.6px",
        height: "537.6px",
        boxSizing: "border-box",
        backgroundColor: "#F5F8FB",
        border: "1.33px solid #2E75B6",
        borderRadius: "89.6px"
      }} /><div key={3} style={{
        position: "absolute",
        left: "652.8px",
        top: "129.6px",
        width: "585.6px",
        height: "537.6px",
        boxSizing: "border-box",
        backgroundColor: "#F5F8FB",
        border: "1.33px solid #2E75B6",
        borderRadius: "89.6px"
      }} /><div key={4} style={{
        position: "absolute",
        left: "62.4px",
        top: "148.8px",
        width: "547.2px",
        height: "499.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"\u2022 Full_Name \u2014 legal/professional name; fix once confirmed"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"\u2022 LinkedIn_URL \u2014 full https link, not a slug"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"\u2022 Email / Phone \u2014 only when known; note SMS consent"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"\u2022 Clearance \u2014 Q/L/Secret/None/Unknown; if public self-statement, say so in Notes \u2014 never invent"}</span></p><p style={{
          lineHeight: "1.2",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"\u2022 City / State / Employer \u2014 from profile or conversation; keep current"}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "676.8px",
        top: "148.8px",
        width: "547.2px",
        height: "499.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"\u2022 Target_Roles \u2014 map to real BFS reqs (Planner, PC, Estimator\u2026)"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"\u2022 Tags \u2014 skill | clearance | geo | passive/active"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"\u2022 Source \u2014 referral name, LinkedIn, ClearanceJobs, fair, prior applicant"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"\u2022 Status / Owner \u2014 one status from the list; one recruiter name"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"\u2022 Next_Action + Due \u2014 verb + channel + date (not \u201Cfollow up\u201D)"}</span></p><p style={{
          lineHeight: "1.2",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"\u2022 Notes \u2014 short context only; never SSN/medical/investigation data"}</span></p></div></div></div>;
};
export default Slide4;
