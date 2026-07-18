import React, { useState, useEffect, useRef } from "react";
const Slide1: React.FC = () => {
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
  return <div id="slide-1" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-1" style={{
      position: "absolute",
      width: "1280px",
      height: "720px",
      overflow: "hidden",
      transformOrigin: "top left",
      color: "#FFFFFF",
      backgroundColor: "#0A1024",
      transform: `scale(${layout.s})`,
      left: layout.x + "px",
      top: layout.y + "px"
    }}><div key={0} style={{
        position: "absolute",
        left: "825.6px",
        top: "24px",
        width: "345.6px",
        height: "4.8px",
        boxSizing: "border-box",
        backgroundColor: "rgba(76, 116, 244, 0.6)",
        border: "1.33px solid rgba(76, 116, 244, 0)"
      }} /><div key={1} style={{
        position: "absolute",
        left: "825.6px",
        top: "52.8px",
        width: "307.2px",
        height: "4.8px",
        boxSizing: "border-box",
        backgroundColor: "rgba(83, 68, 198, 0.55)",
        border: "1.33px solid rgba(83, 68, 198, 0)"
      }} /><div key={2} style={{
        position: "absolute",
        left: "62.4px",
        top: "52.8px",
        width: "528px",
        height: "21.12px",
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
          }}>{"ATOMBEAM TECHNOLOGIES \xB7 MAY 2026"}</span></p></div><div key={3} style={{
        position: "absolute",
        left: "62.4px",
        top: "110.4px",
        width: "451.2px",
        height: "69.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(44pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(44pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"PCM."}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "64.32px",
        top: "190.08px",
        width: "777.6px",
        height: "46.08px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(22pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(22pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#DDE7FF"
          }}>{"The architecture for persistent cognition."}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "65.28px",
        top: "244.8px",
        width: "791.08px",
        height: "48px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.07px 0.07px 0.07px 0.07px",
        ["--pptx-font-scale"]: "0.935",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#BFD1FF"
          }}>{"The Persistent Cognitive Machine, a new architecture from Atombeam Technologies."}</span></p></div><div key={6} style={{
        position: "absolute",
        left: "67.2px",
        top: "388.8px",
        width: "235.2px",
        height: "111.36px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.1)",
        border: "1.33px solid rgba(102, 133, 255, 0.55)",
        borderRadius: "7.68px"
      }} /><div key={7} style={{
        position: "absolute",
        left: "84.48px",
        top: "403.2px",
        width: "200.64px",
        height: "46.08px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"258"}</span></p></div><div key={8} style={{
        position: "absolute",
        left: "84.48px",
        top: "456px",
        width: "200.64px",
        height: "32.64px",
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
            color: "#BFD1FF"
          }}>{"PCM patents"}</span></p></div><div key={9} style={{
        position: "absolute",
        left: "321.6px",
        top: "388.8px",
        width: "235.2px",
        height: "111.36px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.1)",
        border: "1.33px solid rgba(102, 133, 255, 0.55)",
        borderRadius: "7.68px"
      }} /><div key={10} style={{
        position: "absolute",
        left: "338.88px",
        top: "403.2px",
        width: "200.64px",
        height: "46.08px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"RI 1.0"}</span></p></div><div key={11} style={{
        position: "absolute",
        left: "338.88px",
        top: "456px",
        width: "200.64px",
        height: "32.64px",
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
            color: "#BFD1FF"
          }}>{"Working prototype"}</span></p></div><div key={12} style={{
        position: "absolute",
        left: "576px",
        top: "388.8px",
        width: "211.2px",
        height: "111.36px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.1)",
        border: "1.33px solid rgba(102, 133, 255, 0.55)",
        borderRadius: "7.68px"
      }} /><div key={13} style={{
        position: "absolute",
        left: "593.28px",
        top: "403.2px",
        width: "176.64px",
        height: "46.08px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"NIWC"}</span></p></div><div key={14} style={{
        position: "absolute",
        left: "593.28px",
        top: "456px",
        width: "176.64px",
        height: "32.64px",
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
            color: "#BFD1FF"
          }}>{"Navy demonstration"}</span></p></div><div key={15} style={{
        position: "absolute",
        left: "806.4px",
        top: "388.8px",
        width: "225.6px",
        height: "111.36px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.1)",
        border: "1.33px solid rgba(102, 133, 255, 0.55)",
        borderRadius: "7.68px"
      }} /><div key={16} style={{
        position: "absolute",
        left: "823.68px",
        top: "403.2px",
        width: "191.04px",
        height: "46.08px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"DARPA"}</span></p></div><div key={17} style={{
        position: "absolute",
        left: "823.68px",
        top: "456px",
        width: "191.04px",
        height: "32.64px",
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
            color: "#BFD1FF"
          }}>{"Active pursuit"}</span></p></div><div key={18} style={{
        position: "absolute",
        left: "67.2px",
        top: "613.44px",
        width: "557.45px",
        height: "30.72px",
        boxSizing: "border-box",
        backgroundColor: "rgba(255, 255, 255, 0.15)",
        border: "1.33px solid rgba(255, 255, 255, 0)",
        borderRadius: "5.76px"
      }} /><div key={19} style={{
        position: "absolute",
        left: "79.49px",
        top: "622.08px",
        width: "532.88px",
        height: "17.28px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        ["--pptx-font-scale"]: "0.85",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.08",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#DDE7FF"
          }}>{"ATOMBEAM PROPRIETARY; DO NOT SHARE WITHOUT PRIOR WRITTEN PERMISSION"}</span></p></div><div key={20} style={{
        position: "absolute",
        left: "43.2px",
        top: "679.68px",
        width: "115.2px",
        height: "17.28px",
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
            color: "#FFFFFF"
          }}>{"PCM"}</span></p></div><div key={21} style={{
        position: "absolute",
        left: "1032px",
        top: "679.68px",
        width: "225.6px",
        height: "16.32px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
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
            color: "#DDE7FF"
          }}>{"Atombeam Proprietary  \xB7  1 / 17"}</span></p></div></div></div>;
};
export default Slide1;
