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
  return <div id="slide-3" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-3" style={{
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
          }}>{"Key headers in the recruiting database"}</span></p></div><div key={2} style={{
        position: "absolute",
        left: "48px",
        top: "120px",
        width: "1171.2px",
        height: "566.4px",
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
          }}>{"Identity:  Full_Name \xB7 LinkedIn_URL \xB7 Email \xB7 Phone \xB7 City \xB7 State \xB7 Employer"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Fit:  Target_Roles \xB7 Tags (skill | clearance | geo | willingness) \xB7 Clearance (Q / L / Secret / None / Unknown)"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Tracking:  Source \xB7 Date_Added \xB7 Last_Contact \xB7 Status \xB7 Owner \xB7 Next_Action \xB7 Next_Action_Due \xB7 Notes"}</span></p><p style={{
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
          }}>{"Status values: New \u2192 Contacted \u2192 Replied \u2192 Screen \u2192 Submit \u2192 Hired  |  Parked  |  Do-not-contact"}</span></p><p style={{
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
          }}>{"Required from day one: Full_Name, LinkedIn_URL, Clearance (use Unknown if unsure), Target_Roles, Tags,"}</span></p><p style={{
          lineHeight: "1.2",
          marginBottom: "5pt",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Source, Date_Added, Status, Owner, Next_Action, Next_Action_Due."}</span></p><p style={{
          lineHeight: "1.2",
          fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(17pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            color: "#333333"
          }}>{"Email and phone are added as you earn them \u2014 do not invent them."}</span></p></div></div></div>;
};
export default Slide3;
