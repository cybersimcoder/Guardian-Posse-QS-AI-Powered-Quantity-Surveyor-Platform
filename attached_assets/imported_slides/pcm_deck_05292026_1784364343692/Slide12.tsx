import React, { useState, useEffect, useRef } from "react";
const Slide12: React.FC = () => {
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
  return <div id="slide-12" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-12" style={{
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
        left: "0px",
        top: "0px",
        width: "1279.97px",
        height: "6.72px",
        boxSizing: "border-box",
        backgroundColor: "#4C74F4",
        border: "1.33px solid #4C74F4"
      }} /><div key={1} style={{
        position: "absolute",
        left: "0px",
        top: "6.72px",
        width: "1279.97px",
        height: "1.92px",
        boxSizing: "border-box",
        backgroundColor: "#5344C6",
        border: "1.33px solid #5344C6"
      }} /><div key={2} style={{
        position: "absolute",
        left: "57.6px",
        top: "34.56px",
        width: "595.2px",
        height: "24px",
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
            color: "#4C74F4"
          }}>{"12 \xB7 VALIDATION STATUS"}</span></p></div><div key={3} style={{
        position: "absolute",
        left: "57.6px",
        top: "71.04px",
        width: "758.4px",
        height: "43.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        ["--pptx-font-scale"]: "0.775",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "0.96",
          fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(28pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#131B2D"
          }}>{"Validation status: demonstrated, in prototype, planned"}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "103.6px",
        top: "196.32px",
        width: "1072.8px",
        height: "263.48px"
      }}><svg key={0} style={{
          position: "absolute",
          left: "196.8px",
          top: "78.72px",
          width: "62.4px",
          height: "1px",
          overflow: "visible"
        }}><line x1="0" y1="0" x2="62.4" y2="0" stroke="#5344C6" strokeWidth="1.33" /></svg><div key={1} style={{
          position: "absolute",
          left: "0px",
          top: "0px",
          width: "237.6px",
          height: "263.48px",
          boxSizing: "border-box",
          backgroundColor: "#FFFFFF",
          border: "1.33px solid #D8DFEB",
          borderRadius: "8.84px"
        }} /><div key={2} style={{
          position: "absolute",
          left: "17.28px",
          top: "17.28px",
          width: "40.32px",
          height: "30.72px",
          boxSizing: "border-box",
          backgroundColor: "transparent",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0px 0px 0px 0px",
          wordWrap: "break-word"
        }}><p style={{
            lineHeight: "1.2",
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
              fontWeight: "700",
              color: "#5344C6"
            }}>{"1"}</span></p></div><div key={3} style={{
          position: "absolute",
          left: "45.25px",
          top: "18.24px",
          width: "181.44px",
          height: "28.8px",
          boxSizing: "border-box",
          backgroundColor: "transparent",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0px 0px 0px 0px",
          wordWrap: "break-word"
        }}><p style={{
            lineHeight: "1.2",
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
              fontWeight: "700",
              color: "#131B2D"
            }}>{"DEMONSTRATED"}</span></p></div><div key={4} style={{
          position: "absolute",
          left: "19.85px",
          top: "78.24px",
          width: "206.84px",
          height: "139.2px",
          boxSizing: "border-box",
          backgroundColor: "transparent",
          padding: "0.04px 0.04px 0.04px 0.04px",
          wordWrap: "break-word"
        }}><p style={{
            lineHeight: "1.2",
            fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
              color: "#1C2628"
            }}>{"RI 1.0 at NIWC Pacific"}</span></p><p style={{
            lineHeight: "1.2",
            fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
              color: "#1C2628"
            }}>{"April 2026 demo on physical hardware. No hallucinations on test corpus. <25 traces to learn a useful pattern."}</span></p></div><svg key={5} style={{
          position: "absolute",
          left: "475.2px",
          top: "78.72px",
          width: "62.4px",
          height: "1px",
          overflow: "visible"
        }}><line x1="0" y1="0" x2="62.4" y2="0" stroke="#5344C6" strokeWidth="1.33" /></svg><div key={6} style={{
          position: "absolute",
          left: "278.4px",
          top: "0px",
          width: "237.6px",
          height: "263.48px",
          boxSizing: "border-box",
          backgroundColor: "#F4F7FF",
          border: "1.33px solid #CAD7FF",
          borderRadius: "8.84px"
        }} /><div key={7} style={{
          position: "absolute",
          left: "295.68px",
          top: "17.28px",
          width: "40.32px",
          height: "30.72px",
          boxSizing: "border-box",
          backgroundColor: "transparent",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0px 0px 0px 0px",
          wordWrap: "break-word"
        }}><p style={{
            lineHeight: "1.2",
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
              fontWeight: "700",
              color: "#5344C6"
            }}>{"2"}</span></p></div><div key={8} style={{
          position: "absolute",
          left: "323.65px",
          top: "18.24px",
          width: "137.28px",
          height: "28.8px",
          boxSizing: "border-box",
          backgroundColor: "transparent",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0px 0px 0px 0px",
          wordWrap: "break-word"
        }}><p style={{
            lineHeight: "1.2",
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
              fontWeight: "700",
              color: "#131B2D"
            }}>{"IN PROTOTYPE"}</span></p></div><div key={9} style={{
          position: "absolute",
          left: "298.25px",
          top: "78.24px",
          width: "206.84px",
          height: "139.2px",
          boxSizing: "border-box",
          backgroundColor: "transparent",
          padding: "0.04px 0.04px 0.04px 0.04px",
          ["--pptx-font-scale"]: "0.941",
          wordWrap: "break-word"
        }}><p style={{
            lineHeight: "1.08",
            fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
              color: "#1C2628"
            }}>{"Internal proof points"}</span></p><p style={{
            lineHeight: "1.08",
            fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
              color: "#1C2628"
            }}>{"~1/100 LLM compute per query (prototype profiling). Federated learning via geometric updates. Governance gates that refuse uncertainty."}</span></p></div><svg key={10} style={{
          position: "absolute",
          left: "753.6px",
          top: "78.72px",
          width: "62.4px",
          height: "1px",
          overflow: "visible"
        }}><line x1="0" y1="0" x2="62.4" y2="0" stroke="#5344C6" strokeWidth="1.33" /></svg><div key={11} style={{
          position: "absolute",
          left: "556.8px",
          top: "0px",
          width: "237.6px",
          height: "263.48px",
          boxSizing: "border-box",
          backgroundColor: "#FFFFFF",
          border: "1.33px solid #D8DFEB",
          borderRadius: "8.84px"
        }} /><div key={12} style={{
          position: "absolute",
          left: "574.08px",
          top: "17.28px",
          width: "40.32px",
          height: "30.72px",
          boxSizing: "border-box",
          backgroundColor: "transparent",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0px 0px 0px 0px",
          wordWrap: "break-word"
        }}><p style={{
            lineHeight: "1.2",
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
              fontWeight: "700",
              color: "#5344C6"
            }}>{"3"}</span></p></div><div key={13} style={{
          position: "absolute",
          left: "602.05px",
          top: "18.24px",
          width: "169.26px",
          height: "28.8px",
          boxSizing: "border-box",
          backgroundColor: "transparent",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0px 0px 0px 0px",
          wordWrap: "break-word"
        }}><p style={{
            lineHeight: "1.2",
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
              fontWeight: "700",
              color: "#131B2D"
            }}>{"PLANNED EXTERNAL"}</span></p></div><div key={14} style={{
          position: "absolute",
          left: "576.65px",
          top: "78.24px",
          width: "206.84px",
          height: "139.2px",
          boxSizing: "border-box",
          backgroundColor: "transparent",
          padding: "0.04px 0.04px 0.04px 0.04px",
          ["--pptx-font-scale"]: "0.941",
          wordWrap: "break-word"
        }}><p style={{
            lineHeight: "1.08",
            fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
              color: "#1C2628"
            }}>{"Third-party validation"}</span></p><p style={{
            lineHeight: "1.08",
            fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
              color: "#1C2628"
            }}>{"DARPA decision Q3 2026. PCM RI 2.0 self-modifying geometry demo Q4 2026. RI 3.0 product-ready Q1 2027. Third-party benchmarking 2026\u20132027."}</span></p></div><div key={15} style={{
          position: "absolute",
          left: "835.2px",
          top: "0px",
          width: "237.6px",
          height: "263.48px",
          boxSizing: "border-box",
          backgroundColor: "#FFFFFF",
          border: "1.33px solid #D8DFEB",
          borderRadius: "8.84px"
        }} /><div key={16} style={{
          position: "absolute",
          left: "852.48px",
          top: "17.28px",
          width: "40.32px",
          height: "30.72px",
          boxSizing: "border-box",
          backgroundColor: "transparent",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0px 0px 0px 0px",
          wordWrap: "break-word"
        }}><p style={{
            lineHeight: "1.2",
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
              fontWeight: "700",
              color: "#5344C6"
            }}>{"4"}</span></p></div><div key={17} style={{
          position: "absolute",
          left: "880.45px",
          top: "18.24px",
          width: "153.55px",
          height: "28.8px",
          boxSizing: "border-box",
          backgroundColor: "transparent",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0px 0px 0px 0px",
          wordWrap: "break-word"
        }}><p style={{
            lineHeight: "1.2",
            fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(14pt * var(--pptx-font-scale, 1))",
              fontWeight: "700",
              color: "#131B2D"
            }}>{"FIELD VALIDATION"}</span></p></div><div key={18} style={{
          position: "absolute",
          left: "855.05px",
          top: "78.24px",
          width: "206.84px",
          height: "139.2px",
          boxSizing: "border-box",
          backgroundColor: "transparent",
          padding: "0.04px 0.04px 0.04px 0.04px",
          ["--pptx-font-scale"]: "0.941",
          wordWrap: "break-word"
        }}><p style={{
            lineHeight: "1.2",
            fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
              color: "#1C2628"
            }}>{"Customer deployments"}</span></p><p style={{
            lineHeight: "1.2",
            fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
            marginTop: "0",
            marginBottom: "0"
          }}><span style={{
              fontSize: "calc(13.2pt * var(--pptx-font-scale, 1))",
              color: "#1C2628"
            }}>{"Enterprise overlay pilots, edge module deployments, Command-tier defense programs. Customer-reported metrics in field."}</span></p></div></div><div key={5} style={{
        position: "absolute",
        left: "109.49px",
        top: "535.2px",
        width: "1056px",
        height: "78.72px",
        boxSizing: "border-box",
        backgroundColor: "#EEF1F7",
        border: "1.33px solid #D8DFEB",
        borderRadius: "7.68px"
      }} /><div key={6} style={{
        position: "absolute",
        left: "138.29px",
        top: "561.12px",
        width: "998.4px",
        height: "24px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        ["--pptx-font-scale"]: "0.536",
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
            color: "#131B2D"
          }}>{"PCM\u2019s most ambitious claims are in prototype; DARPA and third-party benchmarking convert them to external proof."}</span></p></div><div key={7} style={{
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
          }}>{"12 / 17"}</span></p></div><div key={8} style={{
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
          }}>{"PCM"}</span></p></div></div></div>;
};
export default Slide12;
