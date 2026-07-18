import React, { useState, useEffect, useRef } from "react";
const Slide10: React.FC = () => {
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
  return <div id="slide-10" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-10" style={{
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
        left: "64px",
        top: "595.44px",
        width: "1152px",
        height: "58.93px",
        boxSizing: "border-box",
        backgroundColor: "#10192F",
        borderRadius: "9.82px"
      }} /><div key={1} style={{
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
          }}>{"10 \xB7 OVERLAY ECONOMICS"}</span></p></div><div key={2} style={{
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
          }}>{"PCM"}</span></p></div><div key={3} style={{
        position: "absolute",
        left: "52.8px",
        top: "76.8px",
        width: "843.84px",
        height: "96.59px",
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
          }}>{"Even modest hit rates create very large savings"}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "52.8px",
        top: "133.91px",
        width: "758.4px",
        height: "43.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))"
          }}>{"Based on reported OpenAI inference spend and PCM\u2019s prototype compute profile."}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "455.75px",
        top: "190.19px",
        width: "384.25px",
        height: "40.32px",
        boxSizing: "border-box",
        backgroundColor: "#FFF4E5",
        border: "1.33px solid #F5CA8E",
        borderRadius: "6.72px"
      }} /><div key={6} style={{
        position: "absolute",
        left: "476.25px",
        top: "200.75px",
        width: "348px",
        height: "19.39px",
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
            color: "#F5923C"
          }}>{"ILLUSTRATIVE ECONOMICS \xB7 NOT "}</span><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#F5923C"
          }}>{"A "}</span><span style={{
            fontSize: "calc(12pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#F5923C"
          }}>{"FORECAST"}</span></p></div><div key={7} style={{
        position: "absolute",
        left: "68.16px",
        top: "250.21px",
        width: "350.4px",
        height: "172.8px",
        boxSizing: "border-box",
        backgroundColor: "#F8FAFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "28.8px"
      }} /><div key={8} style={{
        position: "absolute",
        left: "92.16px",
        top: "274.21px",
        width: "302.4px",
        height: "59.52px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(36pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(36pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos Display', sans-serif",
            fontWeight: "700",
            color: "#4C74F4"
          }}>{"$3.5B"}</span></p></div><div key={9} style={{
        position: "absolute",
        left: "92.16px",
        top: "339.49px",
        width: "302.4px",
        height: "26.88px",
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
            color: "#10192F"
          }}>{"Year 1 estimated annual savings"}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "96.96px",
        top: "377.89px",
        width: "292.8px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#5B657B"
          }}>{"~25% average hit rate during ramp"}</span></p></div><div key={11} style={{
        position: "absolute",
        left: "468.48px",
        top: "250.21px",
        width: "350.4px",
        height: "172.8px",
        boxSizing: "border-box",
        backgroundColor: "#F8FAFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "28.8px"
      }} /><div key={12} style={{
        position: "absolute",
        left: "492.48px",
        top: "274.21px",
        width: "302.4px",
        height: "59.52px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(36pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(36pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos Display', sans-serif",
            fontWeight: "700",
            color: "#4C74F4"
          }}>{"$7B"}</span></p></div><div key={13} style={{
        position: "absolute",
        left: "492.48px",
        top: "339.49px",
        width: "302.4px",
        height: "26.88px",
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
            color: "#10192F"
          }}>{"Steady-state annual savings"}</span></p></div><div key={14} style={{
        position: "absolute",
        left: "497.28px",
        top: "377.89px",
        width: "292.8px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#5B657B"
          }}>{"Illustrative 50% hit rate \xD7 $14B"}</span></p></div><div key={15} style={{
        position: "absolute",
        left: "868.8px",
        top: "250.21px",
        width: "350.4px",
        height: "172.8px",
        boxSizing: "border-box",
        backgroundColor: "#F8FAFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "28.8px"
      }} /><div key={16} style={{
        position: "absolute",
        left: "892.8px",
        top: "274.21px",
        width: "302.4px",
        height: "59.52px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(36pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(36pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos Display', sans-serif",
            fontWeight: "700",
            color: "#4C74F4"
          }}>{"$22\u201337B"}</span></p></div><div key={17} style={{
        position: "absolute",
        left: "892.8px",
        top: "339.49px",
        width: "302.4px",
        height: "26.88px",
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
            color: "#10192F"
          }}>{"Industry-wide mature savings"}</span></p></div><div key={18} style={{
        position: "absolute",
        left: "897.6px",
        top: "377.89px",
        width: "292.8px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12.5pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#5B657B"
          }}>{"OpenAI + Anthropic + Google + xAI/Meta"}</span></p></div><div key={19} style={{
        position: "absolute",
        left: "67.2px",
        top: "442.7px",
        width: "1152px",
        height: "134.4px",
        boxSizing: "border-box",
        backgroundColor: "#10192F",
        borderRadius: "22.4px"
      }} /><div key={20} style={{
        position: "absolute",
        left: "129.6px",
        top: "490.51px",
        width: "139.2px",
        height: "38.78px",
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
          }}>{"CORE MECHANISM"}</span></p></div><div key={21} style={{
        position: "absolute",
        left: "268.8px",
        top: "480.82px",
        width: "906.33px",
        height: "58.16px",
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
          }}>{"PCM handles repeatable judgment and memory work so expensive frontier-model calls can be avoided."}</span></p></div><div key={22} style={{
        position: "absolute",
        left: "227.36px",
        top: "601.46px",
        width: "849.6px",
        height: "45.24px",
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
            color: "#e7e6e6"
          }}>{"OpenAI 2026 inference: $14B (Sacra). Mature PCM overlay recovers $22\u201337B/yr across frontier operators \u2014 margin restoration at frontier scale, not incremental cost reduction."}</span></p></div><div key={23} style={{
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
          }}>{"10 / 17"}</span></p></div></div></div>;
};
export default Slide10;
