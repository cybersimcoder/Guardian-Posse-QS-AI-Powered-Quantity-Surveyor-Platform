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
      color: "#000000",
      backgroundColor: "#FFFFFF",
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
          }}>{"03 \xB7 THE SOLUTION"}</span></p></div><div key={1} style={{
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
        width: "818.84px",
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
          }}>{"PCM turns AI from a tool into a learning system"}</span></p></div><div key={3} style={{
        position: "absolute",
        left: "55.68px",
        top: "145.92px",
        width: "758.4px",
        height: "43.2px",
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
          }}>{"Knowledge is stored as geometric structure. Learning is a structural update, not a retraining cycle."}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "52.8px",
        top: "206.4px",
        width: "1176px",
        height: "350.4px",
        boxSizing: "border-box",
        backgroundColor: "#F8FAFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "58.4px"
      }} /><div key={5} style={{
        position: "absolute",
        left: "91.2px",
        top: "244.8px",
        width: "153.6px",
        height: "28.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#4C74F4"
          }}>{"INPUT"}</span></p></div><div key={6} style={{
        position: "absolute",
        left: "89.85px",
        top: "312px",
        width: "216px",
        height: "100.8px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "16.8px"
      }} /><div key={7} style={{
        position: "absolute",
        left: "127.2px",
        top: "326.07px",
        width: "182.4px",
        height: "67.86px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          textIndent: "-30px",
          paddingLeft: "30px",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            marginRight: "8px"
          }}>{"\u2022"}</span><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#10192F"
          }}>{"question\nsensor event\nmission state"}</span></p></div><div key={8} style={{
        position: "absolute",
        left: "424.32px",
        top: "218.88px",
        width: "403.2px",
        height: "28.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5344C6"
          }}>{"COGNITIVE MANIFOLD"}</span></p></div><div key={9} style={{
        position: "absolute",
        left: "419.13px",
        top: "288px",
        width: "417.6px",
        height: "225.6px",
        boxSizing: "border-box",
        backgroundColor: "#EEF1FF",
        border: "1.6px solid #5344C6",
        borderRadius: "50%"
      }} /><div key={10} style={{
        position: "absolute",
        left: "459.45px",
        top: "314.88px",
        width: "336px",
        height: "172.8px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.6px solid #A5A0DC",
        borderRadius: "50%"
      }} /><div key={11} style={{
        position: "absolute",
        left: "486.33px",
        top: "357.12px",
        width: "288px",
        height: "52.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(18pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(18pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#10192F"
          }}>{"persistent structure\nupdates with experience"}</span></p></div><div key={12} style={{
        position: "absolute",
        left: "486.33px",
        top: "326.4px",
        width: "15.36px",
        height: "15.36px",
        boxSizing: "border-box",
        backgroundColor: "#4C74F4",
        borderRadius: "50%"
      }} /><div key={13} style={{
        position: "absolute",
        left: "625.53px",
        top: "316.8px",
        width: "15.36px",
        height: "15.36px",
        boxSizing: "border-box",
        backgroundColor: "#12B8C8",
        borderRadius: "50%"
      }} /><div key={14} style={{
        position: "absolute",
        left: "711.93px",
        top: "427.2px",
        width: "15.36px",
        height: "15.36px",
        boxSizing: "border-box",
        backgroundColor: "#5344C6",
        borderRadius: "50%"
      }} /><div key={15} style={{
        position: "absolute",
        left: "543.93px",
        top: "439.68px",
        width: "15.36px",
        height: "15.36px",
        boxSizing: "border-box",
        backgroundColor: "#1AA684",
        borderRadius: "50%"
      }} /><svg key={16} style={{
        position: "absolute",
        left: "313.53px",
        top: "362.88px",
        width: "96px",
        height: "1px",
        overflow: "visible"
      }}><line x1="0" y1="0" x2="96" y2="0" stroke="#4C74F4" strokeWidth="2.93" /></svg><svg key={17} style={{
        position: "absolute",
        left: "844.41px",
        top: "362.88px",
        width: "99.84px",
        height: "1px",
        overflow: "visible"
      }}><line x1="0" y1="0" x2="99.84" y2="0" stroke="#4C74F4" strokeWidth="2.93" /></svg><div key={18} style={{
        position: "absolute",
        left: "969.6px",
        top: "244.8px",
        width: "172.8px",
        height: "28.8px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#4C74F4"
          }}>{"OUTPUT"}</span></p></div><div key={19} style={{
        position: "absolute",
        left: "951.93px",
        top: "312px",
        width: "216px",
        height: "100.8px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "16.8px"
      }} /><div key={20} style={{
        position: "absolute",
        left: "1004.07px",
        top: "328.62px",
        width: "123.05px",
        height: "67.86px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.2",
          textIndent: "-36px",
          paddingLeft: "36px",
          fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            marginRight: "8px"
          }}>{"\u2022"}</span><span style={{
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#10192F"
          }}>{"answer\nrefusal\naction"}</span></p></div><div key={21} style={{
        position: "absolute",
        left: "96px",
        top: "571.2px",
        width: "244.8px",
        height: "74.88px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "12.48px"
      }} /><div key={22} style={{
        position: "absolute",
        left: "110.4px",
        top: "585.6px",
        width: "91.2px",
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
          }}>{"LEARNS"}</span></p></div><div key={23} style={{
        position: "absolute",
        left: "193.92px",
        top: "585.6px",
        width: "120px",
        height: "24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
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
            fontWeight: "700",
            color: "#10192F"
          }}>{"from use"}</span></p></div><div key={24} style={{
        position: "absolute",
        left: "384px",
        top: "571.2px",
        width: "244.8px",
        height: "74.88px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "12.48px"
      }} /><div key={25} style={{
        position: "absolute",
        left: "398.4px",
        top: "585.6px",
        width: "91.2px",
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
          }}>{"REFUSES"}</span></p></div><div key={26} style={{
        position: "absolute",
        left: "481.92px",
        top: "585.6px",
        width: "120px",
        height: "24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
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
            fontWeight: "700",
            color: "#10192F"
          }}>{"when uncertain"}</span></p></div><div key={27} style={{
        position: "absolute",
        left: "672px",
        top: "571.2px",
        width: "244.8px",
        height: "74.88px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "12.48px"
      }} /><div key={28} style={{
        position: "absolute",
        left: "686.4px",
        top: "585.6px",
        width: "91.2px",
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
          }}>{"RUNS"}</span></p></div><div key={29} style={{
        position: "absolute",
        left: "769.92px",
        top: "585.6px",
        width: "120px",
        height: "24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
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
            fontWeight: "700",
            color: "#10192F"
          }}>{"edge to core"}</span></p></div><div key={30} style={{
        position: "absolute",
        left: "960px",
        top: "571.2px",
        width: "244.8px",
        height: "74.88px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "12.48px"
      }} /><div key={31} style={{
        position: "absolute",
        left: "974.4px",
        top: "585.6px",
        width: "91.2px",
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
          }}>{"FEDERATES"}</span></p></div><div key={32} style={{
        position: "absolute",
        left: "1080px",
        top: "585.6px",
        width: "120px",
        height: "24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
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
            fontWeight: "700",
            color: "#10192F"
          }}>{"KB-scale lessons"}</span></p></div><div key={33} style={{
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
          }}>{"4 / 17"}</span></p></div></div></div>;
};
export default Slide4;
