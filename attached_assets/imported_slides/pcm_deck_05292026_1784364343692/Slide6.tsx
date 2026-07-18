import React, { useState, useEffect, useRef } from "react";
const Slide6: React.FC = () => {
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
  return <div id="slide-6" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-6" style={{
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
            color: "#DDE7FF"
          }}>{"05 \xB7 ALTERNATIVES"}</span></p></div><div key={3} style={{
        position: "absolute",
        left: "57.6px",
        top: "71.04px",
        width: "1008px",
        height: "43.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "0px 0px 0px 0px",
        ["--pptx-font-scale"]: "0.925",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "0.96",
          fontSize: "calc(32pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(32pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"How PCM differs from alternatives"}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "62.4px",
        top: "134.4px",
        width: "940.8px",
        height: "43.2px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        padding: "0.07px 0.07px 0.07px 0.07px",
        ["--pptx-font-scale"]: "0.85",
        wordWrap: "break-word"
      }}><p style={{
          lineHeight: "1.08",
          fontSize: "calc(18pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(18pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#DDE7FF"
          }}>{"The architectural capabilities institutional buyers need \u2014 and where each category falls short."}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "487.77px",
        top: "215.22px",
        width: "178.48px",
        height: "50.39px",
        boxSizing: "border-box",
        backgroundColor: "#2A3D7A",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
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
            color: "#FFFFFF"
          }}>{"PCM"}</span></p></div><div key={6} style={{
        position: "absolute",
        left: "671.5px",
        top: "215.22px",
        width: "178.48px",
        height: "50.39px",
        boxSizing: "border-box",
        backgroundColor: "#1F2D54",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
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
            color: "#FFFFFF"
          }}>{"LLM"}</span></p></div><div key={7} style={{
        position: "absolute",
        left: "855.22px",
        top: "215.22px",
        width: "178.48px",
        height: "50.39px",
        boxSizing: "border-box",
        backgroundColor: "#1F2D54",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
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
            color: "#FFFFFF"
          }}>{"RAG"}</span></p></div><div key={8} style={{
        position: "absolute",
        left: "1038.95px",
        top: "215.22px",
        width: "178.48px",
        height: "50.39px",
        boxSizing: "border-box",
        backgroundColor: "#1F2D54",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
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
            color: "#FFFFFF"
          }}>{"Agents"}</span></p></div><div key={9} style={{
        position: "absolute",
        left: "41.57px",
        top: "268.77px",
        width: "440.94px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#0F1F3D",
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
            fontFamily: "'Aptos', sans-serif",
            color: "#FFFFFF"
          }}>{"Persistent memory across sessions"}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "487.77px",
        top: "268.77px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#2A3D7A",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5BC8AF"
          }}>{"\u2713"}</span></p></div><div key={11} style={{
        position: "absolute",
        left: "671.5px",
        top: "268.77px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#DDC85B"
          }}>{"\u223C"}</span></p></div><div key={12} style={{
        position: "absolute",
        left: "855.22px",
        top: "268.77px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#DDC85B"
          }}>{"\u223C"}</span></p></div><div key={13} style={{
        position: "absolute",
        left: "1038.95px",
        top: "268.77px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#DDC85B"
          }}>{"\u223C"}</span></p></div><div key={14} style={{
        position: "absolute",
        left: "41.57px",
        top: "328.61px",
        width: "440.94px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#0F1F3D",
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
            fontFamily: "'Aptos', sans-serif",
            color: "#FFFFFF"
          }}>{"Learns from use without retraining"}</span></p></div><div key={15} style={{
        position: "absolute",
        left: "487.77px",
        top: "328.61px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#2A3D7A",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5BC8AF"
          }}>{"\u2713"}</span></p></div><div key={16} style={{
        position: "absolute",
        left: "671.5px",
        top: "328.61px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5B6A82"
          }}>{"\u2717"}</span></p></div><div key={17} style={{
        position: "absolute",
        left: "855.22px",
        top: "328.61px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5B6A82"
          }}>{"\u2717"}</span></p></div><div key={18} style={{
        position: "absolute",
        left: "1038.95px",
        top: "328.61px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5B6A82"
          }}>{"\u2717"}</span></p></div><div key={19} style={{
        position: "absolute",
        left: "41.57px",
        top: "388.45px",
        width: "440.94px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#0F1F3D",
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
            fontFamily: "'Aptos', sans-serif",
            color: "#FFFFFF"
          }}>{"Reduces repeated LLM compute"}</span></p></div><div key={20} style={{
        position: "absolute",
        left: "487.77px",
        top: "388.45px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#2A3D7A",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5BC8AF"
          }}>{"\u2713"}</span></p></div><div key={21} style={{
        position: "absolute",
        left: "671.5px",
        top: "388.45px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5B6A82"
          }}>{"\u2717"}</span></p></div><div key={22} style={{
        position: "absolute",
        left: "855.22px",
        top: "388.45px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#DDC85B"
          }}>{"\u223C"}</span></p></div><div key={23} style={{
        position: "absolute",
        left: "1038.95px",
        top: "388.45px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5B6A82"
          }}>{"\u2717"}</span></p></div><div key={24} style={{
        position: "absolute",
        left: "41.57px",
        top: "448.29px",
        width: "440.94px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#0F1F3D",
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
            fontFamily: "'Aptos', sans-serif",
            color: "#FFFFFF"
          }}>{"Edge / offline operation"}</span></p></div><div key={25} style={{
        position: "absolute",
        left: "487.77px",
        top: "448.29px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#2A3D7A",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5BC8AF"
          }}>{"\u2713"}</span></p></div><div key={26} style={{
        position: "absolute",
        left: "671.5px",
        top: "448.29px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#DDC85B"
          }}>{"\u223C"}</span></p></div><div key={27} style={{
        position: "absolute",
        left: "855.22px",
        top: "448.29px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5B6A82"
          }}>{"\u2717"}</span></p></div><div key={28} style={{
        position: "absolute",
        left: "1038.95px",
        top: "448.29px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5B6A82"
          }}>{"\u2717"}</span></p></div><div key={29} style={{
        position: "absolute",
        left: "41.57px",
        top: "508.14px",
        width: "440.94px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#0F1F3D",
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
            fontFamily: "'Aptos', sans-serif",
            color: "#FFFFFF"
          }}>{"Reduces hallucination via gates"}</span></p></div><div key={30} style={{
        position: "absolute",
        left: "487.77px",
        top: "508.14px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#2A3D7A",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5BC8AF"
          }}>{"\u2713"}</span></p></div><div key={31} style={{
        position: "absolute",
        left: "671.5px",
        top: "508.14px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5B6A82"
          }}>{"\u2717"}</span></p></div><div key={32} style={{
        position: "absolute",
        left: "855.22px",
        top: "508.14px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#DDC85B"
          }}>{"\u223C"}</span></p></div><div key={33} style={{
        position: "absolute",
        left: "1038.95px",
        top: "508.14px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5B6A82"
          }}>{"\u2717"}</span></p></div><div key={34} style={{
        position: "absolute",
        left: "41.57px",
        top: "567.98px",
        width: "440.94px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#0F1F3D",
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
            fontFamily: "'Aptos', sans-serif",
            color: "#FFFFFF"
          }}>{"Explains reasoning path"}</span></p></div><div key={35} style={{
        position: "absolute",
        left: "487.77px",
        top: "567.98px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#2A3D7A",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#5BC8AF"
          }}>{"\u2713"}</span></p></div><div key={36} style={{
        position: "absolute",
        left: "671.5px",
        top: "567.98px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#DDC85B"
          }}>{"\u223C"}</span></p></div><div key={37} style={{
        position: "absolute",
        left: "855.22px",
        top: "567.98px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#DDC85B"
          }}>{"\u223C"}</span></p></div><div key={38} style={{
        position: "absolute",
        left: "1038.95px",
        top: "567.98px",
        width: "178.48px",
        height: "56.69px",
        boxSizing: "border-box",
        backgroundColor: "#152545",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "center",
          lineHeight: "1.2",
          fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(24pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Aptos', sans-serif",
            fontWeight: "700",
            color: "#DDC85B"
          }}>{"\u223C"}</span></p></div><div key={39} style={{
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
          }}>{"PCM"}</span></p></div><div key={40} style={{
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
          }}>{"6 / 17"}</span></p></div></div></div>;
};
export default Slide6;
