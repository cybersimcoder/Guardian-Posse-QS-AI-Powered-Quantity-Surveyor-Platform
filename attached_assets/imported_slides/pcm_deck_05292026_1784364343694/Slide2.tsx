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
  return <div id="slide-2" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-2" style={{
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
        backgroundColor: "#10192F"
      }} /><div key={1} style={{
        position: "absolute",
        left: "902.4px",
        top: "-96px",
        width: "441.6px",
        height: "441.6px",
        boxSizing: "border-box",
        backgroundColor: "#5344C6",
        borderRadius: "50%"
      }} /><div key={2} style={{
        position: "absolute",
        left: "-134.4px",
        top: "460.8px",
        width: "384px",
        height: "384px",
        boxSizing: "border-box",
        backgroundColor: "#4C74F4",
        borderRadius: "50%"
      }} /><div key={3} style={{
        position: "absolute",
        left: "0px",
        top: "0px",
        width: "1279.97px",
        height: "11.52px",
        boxSizing: "border-box",
        backgroundColor: "#4C74F4"
      }} /><div key={4} style={{
        position: "absolute",
        left: "52.8px",
        top: "36.48px",
        width: "422.4px",
        height: "28.8px",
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
            color: "#12B8C8"
          }}>{"01 \xB7 THE CATEGORY MOMENT"}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "1118.4px",
        top: "30.72px",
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
            color: "#FFFFFF"
          }}>{"PCM"}</span></p></div><div key={6} style={{
        position: "absolute",
        left: "59.52px",
        top: "94.08px",
        width: "652.8px",
        height: "182.4px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(39pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(39pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos Display', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"THE POST-\nTRANSFORMER\nRACE IS ON."}</span></p></div><div key={7} style={{
        position: "absolute",
        left: "65.28px",
        top: "292.8px",
        width: "685.44px",
        height: "51.7px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#DCE4F5"
          }}>{"The market is funding the search for AI that learns after deployment, runs at the edge, reduces inference cost, and stops making confident guesses."}</span></p></div><div key={8} style={{
        position: "absolute",
        left: "59.52px",
        top: "379.2px",
        width: "795.75px",
        height: "67.2px",
        boxSizing: "border-box",
        backgroundColor: "#1A2646",
        border: "1.33px solid #506696",
        borderRadius: "11.2px"
      }} /><div key={9} style={{
        position: "absolute",
        left: "88.32px",
        top: "398.4px",
        width: "745.13px",
        height: "25.85px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Persistent Cognitive Machine"}</span><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{" "}</span><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"(PCM) "}</span><span style={{
            fontSize: "calc(16pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"is patented, running, and demonstrated."}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "59.52px",
        top: "506.88px",
        width: "235.2px",
        height: "110.4px",
        boxSizing: "border-box",
        backgroundColor: "#F7F7F7",
        borderRadius: "18.4px"
      }} /><div key={11} style={{
        position: "absolute",
        left: "76.8px",
        top: "526.08px",
        width: "201.6px",
        height: "38.4px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos Display', sans-serif",
            fontWeight: "700",
            color: "#4C74F4"
          }}>{"258"}</span></p></div><div key={12} style={{
        position: "absolute",
        left: "80.64px",
        top: "571.2px",
        width: "192px",
        height: "21.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#10192F"
          }}>{"PCM patents"}</span></p></div><div key={13} style={{
        position: "absolute",
        left: "369.6px",
        top: "506.88px",
        width: "235.2px",
        height: "110.4px",
        boxSizing: "border-box",
        backgroundColor: "#F7F7F7",
        borderRadius: "18.4px"
      }} /><div key={14} style={{
        position: "absolute",
        left: "386.88px",
        top: "526.08px",
        width: "201.6px",
        height: "38.4px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos Display', sans-serif",
            fontWeight: "700",
            color: "#4C74F4"
          }}>{"RI 1.0"}</span></p></div><div key={15} style={{
        position: "absolute",
        left: "390.72px",
        top: "571.2px",
        width: "192px",
        height: "21.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#10192F"
          }}>{"working prototype"}</span></p></div><div key={16} style={{
        position: "absolute",
        left: "679.68px",
        top: "506.88px",
        width: "235.2px",
        height: "110.4px",
        boxSizing: "border-box",
        backgroundColor: "#F7F7F7",
        borderRadius: "18.4px"
      }} /><div key={17} style={{
        position: "absolute",
        left: "696.96px",
        top: "526.08px",
        width: "201.6px",
        height: "38.4px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos Display', sans-serif",
            fontWeight: "700",
            color: "#4C74F4"
          }}>{"NIWC"}</span></p></div><div key={18} style={{
        position: "absolute",
        left: "700.8px",
        top: "571.2px",
        width: "192px",
        height: "21.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#10192F"
          }}>{"Navy demonstration"}</span></p></div><div key={19} style={{
        position: "absolute",
        left: "989.76px",
        top: "506.88px",
        width: "235.2px",
        height: "110.4px",
        boxSizing: "border-box",
        backgroundColor: "#F7F7F7",
        borderRadius: "18.4px"
      }} /><div key={20} style={{
        position: "absolute",
        left: "1007.04px",
        top: "526.08px",
        width: "201.6px",
        height: "38.4px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos Display', sans-serif",
            fontWeight: "700",
            color: "#4C74F4"
          }}>{"DARPA"}</span></p></div><div key={21} style={{
        position: "absolute",
        left: "1010.88px",
        top: "571.2px",
        width: "192px",
        height: "21.12px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(13pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#10192F"
          }}>{"active pursuit"}</span></p></div><div key={22} style={{
        position: "absolute",
        left: "59.52px",
        top: "645.12px",
        width: "691.2px",
        height: "28.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(18pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(18pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"The architecture for persistent cognition."}</span></p></div><div key={23} style={{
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
          }}>{"2 / 17"}</span></p></div></div></div>;
};
export default Slide2;
