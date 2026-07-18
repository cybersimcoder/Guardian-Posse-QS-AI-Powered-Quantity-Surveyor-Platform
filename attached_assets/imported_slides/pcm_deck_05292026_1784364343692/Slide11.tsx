import React, { useState, useEffect, useRef } from "react";
const Slide11: React.FC = () => {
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
  return <div id="slide-11" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-11" style={{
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
        backgroundColor: "#FFFFFF"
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
          }}>{"11 \xB7 DEFENSIBILITY"}</span></p></div><div key={2} style={{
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
        width: "710.4px",
        height: "72px",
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
          }}>{"Why PCM, not the labs"}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "55.68px",
        top: "145.92px",
        width: "829.05px",
        height: "22.62px",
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
          }}>{"PCM is the only architecture positioned to deliver frontier-scale savings under patent protection."}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "62.4px",
        top: "201.6px",
        width: "384px",
        height: "393.6px",
        boxSizing: "border-box",
        backgroundColor: "#10192F",
        borderRadius: "64px"
      }} /><div key={6} style={{
        position: "absolute",
        left: "96px",
        top: "233.76px",
        width: "321.6px",
        height: "120px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(31pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(31pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos Display', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"FOUR LAYERS\nOF PROTECTION."}</span></p></div><div key={7} style={{
        position: "absolute",
        left: "97.92px",
        top: "398.4px",
        width: "319.68px",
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
            color: "#DAE2F5"
          }}>{"Patent \xB7 architecture \xB7 prototype \xB7 silicon."}</span></p></div><div key={8} style={{
        position: "absolute",
        left: "120px",
        top: "490.08px",
        width: "122.88px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "#24345C",
        borderRadius: "4.48px"
      }} /><div key={9} style={{
        position: "absolute",
        left: "129.6px",
        top: "494.88px",
        width: "100.8px",
        height: "14.4px",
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
            color: "#FFFFFF"
          }}>{"patents"}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "268.8px",
        top: "490.08px",
        width: "122.88px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "#24345C",
        borderRadius: "4.48px"
      }} /><div key={11} style={{
        position: "absolute",
        left: "278.4px",
        top: "494.88px",
        width: "100.8px",
        height: "14.4px",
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
            color: "#FFFFFF"
          }}>{"architecture"}</span></p></div><div key={12} style={{
        position: "absolute",
        left: "120px",
        top: "533.28px",
        width: "122.88px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "#24345C",
        borderRadius: "4.48px"
      }} /><div key={13} style={{
        position: "absolute",
        left: "129.6px",
        top: "538.08px",
        width: "100.8px",
        height: "14.4px",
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
            color: "#FFFFFF"
          }}>{"prototype"}</span></p></div><div key={14} style={{
        position: "absolute",
        left: "268.8px",
        top: "533.28px",
        width: "122.88px",
        height: "26.88px",
        boxSizing: "border-box",
        backgroundColor: "#24345C",
        borderRadius: "4.48px"
      }} /><div key={15} style={{
        position: "absolute",
        left: "278.4px",
        top: "538.08px",
        width: "100.8px",
        height: "14.4px",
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
            color: "#FFFFFF"
          }}>{"silicon"}</span></p></div><div key={16} style={{
        position: "absolute",
        left: "484.8px",
        top: "201.6px",
        width: "321.6px",
        height: "182.4px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "30.4px"
      }} /><div key={17} style={{
        position: "absolute",
        left: "484.8px",
        top: "201.6px",
        width: "4.8px",
        height: "175.68px",
        boxSizing: "border-box",
        backgroundColor: "#4C74F4"
      }} /><div key={18} style={{
        position: "absolute",
        left: "508.8px",
        top: "222.72px",
        width: "273.6px",
        height: "36.48px",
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
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#10192F"
          }}>{"Patent moat"}</span></p></div><div key={19} style={{
        position: "absolute",
        left: "508.8px",
        top: "270.72px",
        width: "273.6px",
        height: "72px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(12.3pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12.3pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#5B657B"
          }}>{"258 filings, four families: architecture, chip-IP, embodied AI, deployment. 52 issued or allowed. Near-100% grant rate on examined applications."}</span></p></div><div key={20} style={{
        position: "absolute",
        left: "844.8px",
        top: "201.6px",
        width: "321.6px",
        height: "182.4px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "30.4px"
      }} /><div key={21} style={{
        position: "absolute",
        left: "844.8px",
        top: "201.6px",
        width: "4.8px",
        height: "175.68px",
        boxSizing: "border-box",
        backgroundColor: "#4C74F4"
      }} /><div key={22} style={{
        position: "absolute",
        left: "868.8px",
        top: "222.72px",
        width: "273.6px",
        height: "36.48px",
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
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#10192F"
          }}>{"Architectural depth"}</span></p></div><div key={23} style={{
        position: "absolute",
        left: "868.8px",
        top: "270.72px",
        width: "273.6px",
        height: "72px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(12.3pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12.3pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#5B657B"
          }}>{"Brian Galvin\u2019s geometric framework (GGD): non-obvious math, years of iteration. RI 1.0 at NIWC Pacific April 2026 \u2014 no hallucinations, <25 traces to learn a pattern."}</span></p></div><div key={24} style={{
        position: "absolute",
        left: "484.8px",
        top: "398.4px",
        width: "321.6px",
        height: "182.4px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "30.4px"
      }} /><div key={25} style={{
        position: "absolute",
        left: "484.8px",
        top: "398.4px",
        width: "4.8px",
        height: "175.68px",
        boxSizing: "border-box",
        backgroundColor: "#5344C6"
      }} /><div key={26} style={{
        position: "absolute",
        left: "508.8px",
        top: "419.52px",
        width: "273.6px",
        height: "36.48px",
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
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#10192F"
          }}>{"Silicon-layer extension"}</span></p></div><div key={27} style={{
        position: "absolute",
        left: "508.8px",
        top: "467.52px",
        width: "273.6px",
        height: "72px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(12.3pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12.3pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#5B657B"
          }}>{"May 2026 chip-IP filings extend the architecture into edge silicon. Software copies are blocked from PCM-native hardware. ARM-style chip-IP licensing path."}</span></p></div><div key={28} style={{
        position: "absolute",
        left: "844.8px",
        top: "398.4px",
        width: "321.6px",
        height: "182.4px",
        boxSizing: "border-box",
        backgroundColor: "#FFFFFF",
        border: "1.33px solid #DAE0ED",
        borderRadius: "30.4px"
      }} /><div key={29} style={{
        position: "absolute",
        left: "844.8px",
        top: "398.4px",
        width: "4.8px",
        height: "175.68px",
        boxSizing: "border-box",
        backgroundColor: "#4C74F4"
      }} /><div key={30} style={{
        position: "absolute",
        left: "868.8px",
        top: "419.52px",
        width: "273.6px",
        height: "36.48px",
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
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#10192F"
          }}>{"Why labs can\u2019t shortcut it"}</span></p></div><div key={31} style={{
        position: "absolute",
        left: "868.8px",
        top: "467.52px",
        width: "273.6px",
        height: "72px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0px 0px 0px 0px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.2",
          fontSize: "calc(12.3pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(12.3pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            color: "#5B657B"
          }}>{"Frontier labs would need to redesign their stack, route around the patent estate, and catch up on years of prototype work \u2014 while PCM is already in prototype and demonstrated."}</span></p></div><div key={32} style={{
        position: "absolute",
        left: "489.6px",
        top: "609.6px",
        width: "710.4px",
        height: "33.6px",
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
            fontSize: "calc(15pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#10192F"
          }}>{"Takeaway: PCM is the architecture for the $22\u201337B inference-savings opportunity, and the patent estate defines who can deliver it."}</span></p></div><div key={33} style={{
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
          }}>{"11 / 17"}</span></p></div></div></div>;
};
export default Slide11;
