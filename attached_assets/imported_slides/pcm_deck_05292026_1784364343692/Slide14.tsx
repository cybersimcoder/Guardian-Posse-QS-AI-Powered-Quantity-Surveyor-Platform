import React, { useState, useEffect, useRef } from "react";
const Slide14: React.FC = () => {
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
  return <div id="slide-14" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-14" style={{
      position: "absolute",
      width: "1280px",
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
          }}>{"14 \xB7 LEADERSHIP"}</span></p></div><div key={1} style={{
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
          }}>{"PCM"}</span></p></div><div key={2} style={{
        position: "absolute",
        left: "52.8px",
        top: "76.8px",
        width: "838.47px",
        height: "48.47px",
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
          }}>{"Core team and board"}</span></p></div><div key={3} style={{
        position: "absolute",
        left: "73.6px",
        top: "576px",
        width: "1132.8px",
        height: "67.2px",
        boxSizing: "border-box",
        backgroundColor: "#F8FAFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "11.2px"
      }} /><div key={4} style={{
        position: "absolute",
        left: "405.71px",
        top: "598.29px",
        width: "471.78px",
        height: "22.62px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))"
          }}>{"Core team shown; full bios available on request."}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "1053.6px",
        top: "452.85px",
        width: "163.2px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos Display', sans-serif",
            fontWeight: "700",
            color: "#131B2D"
          }}>{"PCM"}</span></p></div><div key={6} style={{
        position: "absolute",
        left: "83.74px",
        top: "204px",
        width: "350.4px",
        height: "147.84px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #D9E2F1",
        borderRadius: "6.88px"
      }} /><div key={7} style={{
        position: "absolute",
        left: "101.02px",
        top: "228px",
        width: "43.2px",
        height: "43.2px",
        boxSizing: "border-box",
        backgroundColor: "#4C74F4",
        border: "1.33px solid rgba(76, 116, 244, 0)",
        borderRadius: "50%"
      }} /><div key={8} style={{
        position: "absolute",
        left: "101.02px",
        top: "240.48px",
        width: "43.2px",
        height: "19.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"C"}</span></p></div><div key={9} style={{
        position: "absolute",
        left: "155.74px",
        top: "228px",
        width: "259.2px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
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
            color: "#131B2D"
          }}>{"Charles Yeomans"}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "155.74px",
        top: "259.68px",
        width: "259.2px",
        height: "21.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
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
          }}>{"Founder & CEO"}</span></p></div><div key={11} style={{
        position: "absolute",
        left: "102.94px",
        top: "289.44px",
        width: "309.12px",
        height: "67.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.03px 0.03px 0.03px 0.03px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))"
          }}>{"Naval Intelligence; Stanford MBA; Atombeam founder."}</span></p></div><div key={12} style={{
        position: "absolute",
        left: "481.6px",
        top: "370.08px",
        width: "350.4px",
        height: "147.84px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #D9E2F1",
        borderRadius: "6.88px"
      }} /><div key={13} style={{
        position: "absolute",
        left: "498.88px",
        top: "394.08px",
        width: "43.2px",
        height: "43.2px",
        boxSizing: "border-box",
        backgroundColor: "#5344C6",
        border: "1.33px solid rgba(83, 68, 198, 0)",
        borderRadius: "50%"
      }} /><div key={14} style={{
        position: "absolute",
        left: "498.88px",
        top: "406.56px",
        width: "43.2px",
        height: "19.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"J"}</span></p></div><div key={15} style={{
        position: "absolute",
        left: "553.6px",
        top: "394.08px",
        width: "259.2px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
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
            color: "#131B2D"
          }}>{"John Rogers"}</span></p></div><div key={16} style={{
        position: "absolute",
        left: "553.6px",
        top: "425.76px",
        width: "259.2px",
        height: "21.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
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
          }}>{"Board"}</span></p></div><div key={17} style={{
        position: "absolute",
        left: "491.2px",
        top: "459.36px",
        width: "331.2px",
        height: "46.08px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.03px 0.03px 0.03px 0.03px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))"
          }}>{"Former Assistant Secretary of Defense; experienced board executive."}</span></p></div><div key={18} style={{
        position: "absolute",
        left: "880.54px",
        top: "204px",
        width: "350.4px",
        height: "147.84px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #D9E2F1",
        borderRadius: "6.88px"
      }} /><div key={19} style={{
        position: "absolute",
        left: "897.82px",
        top: "228px",
        width: "43.2px",
        height: "43.2px",
        boxSizing: "border-box",
        backgroundColor: "#10A37F",
        border: "1.33px solid rgba(16, 163, 127, 0)",
        borderRadius: "50%"
      }} /><div key={20} style={{
        position: "absolute",
        left: "897.82px",
        top: "240.48px",
        width: "43.2px",
        height: "19.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"A"}</span></p></div><div key={21} style={{
        position: "absolute",
        left: "952.54px",
        top: "228px",
        width: "259.2px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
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
            color: "#131B2D"
          }}>{"Alex Tucker, PhD"}</span></p></div><div key={22} style={{
        position: "absolute",
        left: "952.54px",
        top: "259.68px",
        width: "259.2px",
        height: "21.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
        ["--pptx-font-scale"]: "0.548",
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
          }}>{"Distinguished Engineer, AI Systems"}</span></p></div><div key={23} style={{
        position: "absolute",
        left: "899.74px",
        top: "289.44px",
        width: "309.12px",
        height: "46.08px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.03px 0.03px 0.03px 0.03px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))"
          }}>{"Theoretical astrophysics; PCM architect."}</span></p></div><div key={24} style={{
        position: "absolute",
        left: "482.14px",
        top: "203.22px",
        width: "350.4px",
        height: "147.84px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #D9E2F1",
        borderRadius: "6.88px"
      }} /><div key={25} style={{
        position: "absolute",
        left: "499.42px",
        top: "227.22px",
        width: "43.2px",
        height: "43.2px",
        boxSizing: "border-box",
        backgroundColor: "#F6A623",
        border: "1.33px solid rgba(246, 166, 35, 0)",
        borderRadius: "50%"
      }} /><div key={26} style={{
        position: "absolute",
        left: "499.42px",
        top: "239.7px",
        width: "43.2px",
        height: "19.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"B"}</span></p></div><div key={27} style={{
        position: "absolute",
        left: "554.14px",
        top: "227.22px",
        width: "259.2px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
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
            color: "#131B2D"
          }}>{"Brian Galvin"}</span></p></div><div key={28} style={{
        position: "absolute",
        left: "554.14px",
        top: "258.9px",
        width: "259.2px",
        height: "21.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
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
          }}>{"Chief Scientist"}</span></p></div><div key={29} style={{
        position: "absolute",
        left: "501.34px",
        top: "292.5px",
        width: "309.12px",
        height: "46.08px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.03px 0.03px 0.03px 0.03px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))"
          }}>{"Invented the PCM; physicist and former Fortune 500 CTO (twice)."}</span></p></div><div key={30} style={{
        position: "absolute",
        left: "880px",
        top: "370.08px",
        width: "350.4px",
        height: "147.84px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #D9E2F1",
        borderRadius: "6.88px"
      }} /><div key={31} style={{
        position: "absolute",
        left: "897.28px",
        top: "394.08px",
        width: "43.2px",
        height: "43.2px",
        boxSizing: "border-box",
        backgroundColor: "#131B2D",
        border: "1.33px solid rgba(19, 27, 45, 0)",
        borderRadius: "50%"
      }} /><div key={32} style={{
        position: "absolute",
        left: "897.28px",
        top: "406.56px",
        width: "43.2px",
        height: "19.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"C"}</span></p></div><div key={33} style={{
        position: "absolute",
        left: "952px",
        top: "394.08px",
        width: "259.2px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
        ["--pptx-font-scale"]: "0.559",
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
            color: "#131B2D"
          }}>{"RADM Christian Becker (ret.)"}</span></p></div><div key={34} style={{
        position: "absolute",
        left: "952px",
        top: "425.76px",
        width: "259.2px",
        height: "21.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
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
          }}>{"Board"}</span></p></div><div key={35} style={{
        position: "absolute",
        left: "897.28px",
        top: "459.36px",
        width: "313.92px",
        height: "46.08px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.03px 0.03px 0.03px 0.03px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))"
          }}>{"Former Commander, NAVWAR; led key NRO program."}</span></p></div><div key={36} style={{
        position: "absolute",
        left: "83.74px",
        top: "370.08px",
        width: "350.4px",
        height: "147.84px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #D9E2F1",
        borderRadius: "6.88px"
      }} /><div key={37} style={{
        position: "absolute",
        left: "101.02px",
        top: "394.08px",
        width: "43.2px",
        height: "43.2px",
        boxSizing: "border-box",
        backgroundColor: "#4C74F4",
        border: "1.33px solid rgba(76, 116, 244, 0)",
        borderRadius: "50%"
      }} /><div key={38} style={{
        position: "absolute",
        left: "101.02px",
        top: "406.56px",
        width: "43.2px",
        height: "19.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"A"}</span></p></div><div key={39} style={{
        position: "absolute",
        left: "155.74px",
        top: "394.08px",
        width: "259.2px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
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
            color: "#131B2D"
          }}>{"Alan McCord, PhD"}</span></p></div><div key={40} style={{
        position: "absolute",
        left: "155.74px",
        top: "425.76px",
        width: "259.2px",
        height: "21.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0.03px 0.03px 0.03px 0.03px",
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
          }}>{"Principal AI Scientist"}</span></p></div><div key={41} style={{
        position: "absolute",
        left: "102.94px",
        top: "452.64px",
        width: "309.12px",
        height: "46.08px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.03px 0.03px 0.03px 0.03px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#1C2628"
          }}>{"Physics PhD, former CTO, Nokia Software. "}</span></p></div><div key={42} style={{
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
          }}>{"14 / 17"}</span></p></div></div></div>;
};
export default Slide14;
