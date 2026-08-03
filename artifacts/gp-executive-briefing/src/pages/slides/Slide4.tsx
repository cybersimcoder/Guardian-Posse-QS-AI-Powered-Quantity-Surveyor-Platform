import React, { useState, useEffect, useRef } from "react";
import img_1 from "../../assets/images/image_1.png";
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
  return <div id="slide-4" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-4" style={{
      position: "absolute",
      width: "1280px",
      height: "720px",
      overflow: "hidden",
      transformOrigin: "top left",
      color: "#FFFFFF",
      backgroundColor: "#1A3A5C",
      transform: `scale(${layout.s})`,
      left: layout.x + "px",
      top: layout.y + "px"
    }}><div key={0} style={{
        position: "absolute",
        left: "28.8px",
        top: "17.28px",
        width: "26.88px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C",
        borderRadius: "4.8px"
      }} /><div key={1} style={{
        position: "absolute",
        left: "28.8px",
        top: "17.28px",
        width: "26.88px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Calibri', 'Helvetica Neue', Arial, sans-serif",
            fontWeight: "700",
            color: "#06192D"
          }}>{"GP"}</span></p></div><div key={2} style={{
        position: "absolute",
        left: "62.4px",
        top: "17.28px",
        width: "240px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Guardian Posse LLC"}</span></p></div><div key={3} style={{
        position: "absolute",
        left: "38.4px",
        top: "72px",
        width: "207.25px",
        height: "31.8px",
        boxSizing: "border-box",
        backgroundColor: "#06192D",
        border: "1px solid #E2B33C",
        borderRadius: "7.34px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"NUCLEUS"}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "38.4px",
        top: "110.4px",
        width: "480px",
        height: "144px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.32",
          fontSize: "calc(33pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(33pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"504 Filed Inventions."}</span></p><p style={{
          textAlign: "left",
          lineHeight: "1.32",
          fontSize: "calc(33pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(33pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"One Portfolio."}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "38.4px",
        top: "246.84px",
        width: "480px",
        height: "52.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(34pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(34pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"AI Governance"}</span></p></div><div key={6} style={{
        position: "absolute",
        left: "28.8px",
        top: "312.12px",
        width: "480px",
        height: "67.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.68",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#99AABB"
          }}>{"28 initial applications filed July 7, 2026 with the USPTO."}</span></p><p style={{
          textAlign: "left",
          lineHeight: "1.68",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#99AABB"
          }}>{"Portfolio expands with every new governance composition."}</span></p></div><div key={7} style={{
        position: "absolute",
        left: "547.2px",
        top: "69.12px",
        width: "672px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#0D1E35",
        border: "1px solid #1A3050"
      }} /><div key={8} style={{
        position: "absolute",
        left: "547.2px",
        top: "69.12px",
        width: "4.8px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={9} style={{
        position: "absolute",
        left: "561.6px",
        top: "75.84px",
        width: "518.4px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#CCDDEE"
          }}>{"AI Governance & Model Lifecycle"}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "1080px",
        top: "75.84px",
        width: "129.6px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"68 inventions"}</span></p></div><div key={11} style={{
        position: "absolute",
        left: "547.2px",
        top: "126.72px",
        width: "672px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#0D1E35",
        border: "1px solid #1A3050"
      }} /><div key={12} style={{
        position: "absolute",
        left: "547.2px",
        top: "126.72px",
        width: "4.8px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={13} style={{
        position: "absolute",
        left: "561.6px",
        top: "133.44px",
        width: "518.4px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#CCDDEE"
          }}>{"Video Codec Governance"}</span></p></div><div key={14} style={{
        position: "absolute",
        left: "1084.8px",
        top: "133.44px",
        width: "124.8px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"52 inventions"}</span></p></div><div key={15} style={{
        position: "absolute",
        left: "547.2px",
        top: "184.32px",
        width: "672px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#0D1E35",
        border: "1px solid #1A3050"
      }} /><div key={16} style={{
        position: "absolute",
        left: "547.2px",
        top: "184.32px",
        width: "4.8px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={17} style={{
        position: "absolute",
        left: "561.6px",
        top: "191.04px",
        width: "518.4px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#CCDDEE"
          }}>{"RTOS Compliance & Kernel Speed"}</span></p></div><div key={18} style={{
        position: "absolute",
        left: "1084.8px",
        top: "191.04px",
        width: "124.8px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"44 inventions"}</span></p></div><div key={19} style={{
        position: "absolute",
        left: "547.2px",
        top: "241.92px",
        width: "672px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#0D1E35",
        border: "1px solid #1A3050"
      }} /><div key={20} style={{
        position: "absolute",
        left: "547.2px",
        top: "241.92px",
        width: "4.8px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={21} style={{
        position: "absolute",
        left: "561.6px",
        top: "248.64px",
        width: "518.4px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#CCDDEE"
          }}>{"Drone / UAS Domain Sovereignty"}</span></p></div><div key={22} style={{
        position: "absolute",
        left: "1084.8px",
        top: "248.64px",
        width: "124.8px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"32 inventions"}</span></p></div><div key={23} style={{
        position: "absolute",
        left: "547.2px",
        top: "299.52px",
        width: "672px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#0D1E35",
        border: "1px solid #1A3050"
      }} /><div key={24} style={{
        position: "absolute",
        left: "547.2px",
        top: "299.52px",
        width: "4.8px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={25} style={{
        position: "absolute",
        left: "561.6px",
        top: "306.24px",
        width: "518.4px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#CCDDEE"
          }}>{"Maritime Operations Governance"}</span></p></div><div key={26} style={{
        position: "absolute",
        left: "1084.8px",
        top: "306.24px",
        width: "124.8px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"28 inventions"}</span></p></div><div key={27} style={{
        position: "absolute",
        left: "547.2px",
        top: "357.12px",
        width: "672px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#0D1E35",
        border: "1px solid #1A3050"
      }} /><div key={28} style={{
        position: "absolute",
        left: "547.2px",
        top: "357.12px",
        width: "4.8px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={29} style={{
        position: "absolute",
        left: "561.6px",
        top: "363.84px",
        width: "518.4px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#CCDDEE"
          }}>{"ISR Intelligence & Cross-Domain"}</span></p></div><div key={30} style={{
        position: "absolute",
        left: "1084.8px",
        top: "363.84px",
        width: "124.8px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"36 inventions"}</span></p></div><div key={31} style={{
        position: "absolute",
        left: "547.2px",
        top: "414.72px",
        width: "672px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#0D1E35",
        border: "1px solid #1A3050"
      }} /><div key={32} style={{
        position: "absolute",
        left: "547.2px",
        top: "414.72px",
        width: "4.8px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={33} style={{
        position: "absolute",
        left: "561.6px",
        top: "421.44px",
        width: "518.4px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#CCDDEE"
          }}>{"Post-Quantum & Zero-Knowledge"}</span></p></div><div key={34} style={{
        position: "absolute",
        left: "1084.8px",
        top: "421.44px",
        width: "124.8px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"48 inventions"}</span></p></div><div key={35} style={{
        position: "absolute",
        left: "547.2px",
        top: "472.32px",
        width: "672px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#0D1E35",
        border: "1px solid #1A3050"
      }} /><div key={36} style={{
        position: "absolute",
        left: "547.2px",
        top: "472.32px",
        width: "4.8px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={37} style={{
        position: "absolute",
        left: "561.6px",
        top: "479.04px",
        width: "518.4px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#CCDDEE"
          }}>{"Federated & Human Oversight"}</span></p></div><div key={38} style={{
        position: "absolute",
        left: "1084.8px",
        top: "479.04px",
        width: "124.8px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"40 inventions"}</span></p></div><div key={39} style={{
        position: "absolute",
        left: "547.2px",
        top: "529.92px",
        width: "672px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#0D1E35",
        border: "1px solid #1A3050"
      }} /><div key={40} style={{
        position: "absolute",
        left: "547.2px",
        top: "529.92px",
        width: "4.8px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={41} style={{
        position: "absolute",
        left: "561.6px",
        top: "536.64px",
        width: "518.4px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#CCDDEE"
          }}>{"Legal AI & Compliance Bridge"}</span></p></div><div key={42} style={{
        position: "absolute",
        left: "1084.8px",
        top: "536.64px",
        width: "124.8px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"24 inventions"}</span></p></div><div key={43} style={{
        position: "absolute",
        left: "547.2px",
        top: "587.52px",
        width: "672px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#0D1E35",
        border: "1px solid #1A3050"
      }} /><div key={44} style={{
        position: "absolute",
        left: "547.2px",
        top: "587.52px",
        width: "4.8px",
        height: "49.92px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={45} style={{
        position: "absolute",
        left: "561.6px",
        top: "594.24px",
        width: "518.4px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#CCDDEE"
          }}>{"Supply Chain & Lifecycle Evidence"}</span></p></div><div key={46} style={{
        position: "absolute",
        left: "1071.06px",
        top: "594.24px",
        width: "138.54px",
        height: "33.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#E2B33C"
          }}>{"132 inventions"}</span></p></div><div key={47} style={{
        position: "absolute",
        left: "28.8px",
        top: "662.4px",
        width: "528px",
        height: "21.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(11pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(11pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#445566"
          }}>{"CONFIDENTIAL \u2014 GUARDIAN POSSE LLC \u2014 2026"}</span></p></div><div key={48} style={{
        position: "absolute",
        left: "816px",
        top: "662.4px",
        width: "115.2px",
        height: "21.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "right",
          lineHeight: "1.2",
          fontSize: "calc(11pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(11pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            color: "#445566"
          }}>{"04 / 20"}</span></p></div><img key={49} src={img_1} alt="guardian-posse-logo.png" style={{
        position: "absolute",
        left: "26.88px",
        top: "15.36px",
        width: "30.72px",
        height: "30.72px",
        boxSizing: "border-box",
        objectFit: "fill"
      }} /></div></div>;
};
export default Slide4;
