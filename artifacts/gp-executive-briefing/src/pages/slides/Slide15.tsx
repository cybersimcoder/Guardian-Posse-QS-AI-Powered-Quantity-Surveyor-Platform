import React, { useState, useEffect, useRef } from "react";
import img_1 from "../../assets/images/image_1.png";
const Slide15: React.FC = () => {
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
  return <div id="slide-15" ref={outerRef} className="w-screen h-screen overflow-hidden relative" style={{
    backgroundColor: "#000"
  }}><div id="slide-inner-15" style={{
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
        width: "316.8px",
        height: "30.72px",
        boxSizing: "border-box",
        backgroundColor: "#06192D",
        border: "1px solid #E2B33C",
        borderRadius: "7.09px",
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
          }}>{"DEFENSE & FEDERAL"}</span></p></div><div key={4} style={{
        position: "absolute",
        left: "38.4px",
        top: "105.6px",
        width: "1180.8px",
        height: "48px",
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
          fontSize: "calc(27pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(27pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Every Domain Has a Named PCM Family"}</span></p></div><div key={5} style={{
        position: "absolute",
        left: "38.4px",
        top: "158.4px",
        width: "1152px",
        height: "28.8px",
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
            color: "#99AABB"
          }}>{"Nucleus covers the full federal mission stack \u2014 each domain with patent-protected governance receipts and VeriGate chain coverage."}</span></p></div><div key={6} style={{
        position: "absolute",
        left: "28.8px",
        top: "201.6px",
        width: "614.4px",
        height: "80.64px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #112233"
      }} /><div key={7} style={{
        position: "absolute",
        left: "28.8px",
        top: "201.6px",
        width: "4.8px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={8} style={{
        position: "absolute",
        left: "38.4px",
        top: "206.4px",
        width: "595.2px",
        height: "24px",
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
          fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"ISR Intelligence \u2014 FAM-ISR"}</span></p></div><div key={9} style={{
        position: "absolute",
        left: "38.4px",
        top: "242.4px",
        width: "595.2px",
        height: "31.68px",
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
            color: "#99AABB"
          }}>{"Frame-level CRTA chain on every surveillance asset. Multi-sensor co-location proof. Operator testimony receipt bound to chain."}</span></p></div><div key={10} style={{
        position: "absolute",
        left: "28.8px",
        top: "340.8px",
        width: "614.4px",
        height: "80.64px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #112233"
      }} /><div key={11} style={{
        position: "absolute",
        left: "28.8px",
        top: "340.8px",
        width: "4.8px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={12} style={{
        position: "absolute",
        left: "38.4px",
        top: "345.6px",
        width: "595.2px",
        height: "24px",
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
          fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Drone / UAS \u2014 FAM-DRG"}</span></p></div><div key={13} style={{
        position: "absolute",
        left: "38.4px",
        top: "381.12px",
        width: "595.2px",
        height: "31.68px",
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
            color: "#99AABB"
          }}>{"BVLOS chain receipts, swarm AI governance, vessel-launched drone authorization, exclusion zone enforcement."}</span></p></div><div key={14} style={{
        position: "absolute",
        left: "28.8px",
        top: "480px",
        width: "614.4px",
        height: "79.68px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #112233"
      }} /><div key={15} style={{
        position: "absolute",
        left: "28.8px",
        top: "480px",
        width: "4.8px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#E2B33C",
        border: "1.33px solid #E2B33C"
      }} /><div key={16} style={{
        position: "absolute",
        left: "38.4px",
        top: "484.8px",
        width: "595.2px",
        height: "24px",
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
          fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Maritime Operations \u2014 FAM-MAR"}</span></p></div><div key={17} style={{
        position: "absolute",
        left: "38.4px",
        top: "521.17px",
        width: "595.2px",
        height: "31.68px",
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
            color: "#99AABB"
          }}>{"AIS track integrity, maritime mesh relay, multinational relay bridge, chain-of-custody to coast guard record."}</span></p></div><div key={18} style={{
        position: "absolute",
        left: "662.4px",
        top: "201.6px",
        width: "585.6px",
        height: "80.64px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #112233"
      }} /><div key={19} style={{
        position: "absolute",
        left: "662.4px",
        top: "201.6px",
        width: "4.8px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#4F7FFF",
        border: "1.33px solid #4F7FFF"
      }} /><div key={20} style={{
        position: "absolute",
        left: "672px",
        top: "206.4px",
        width: "566.4px",
        height: "24px",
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
          fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Cross-Domain Sovereignty \u2014 FAM-XD"}</span></p></div><div key={21} style={{
        position: "absolute",
        left: "672px",
        top: "239.9px",
        width: "566.4px",
        height: "31.68px",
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
            color: "#99AABB"
          }}>{"Single receipt architecture spanning Drone, Maritime, ISR, and VR/Synthetic. Top-level patent root over all domain families."}</span></p></div><div key={22} style={{
        position: "absolute",
        left: "662.4px",
        top: "340.8px",
        width: "585.6px",
        height: "80.64px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #112233"
      }} /><div key={23} style={{
        position: "absolute",
        left: "662.4px",
        top: "340.8px",
        width: "4.8px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#4F7FFF",
        border: "1.33px solid #4F7FFF"
      }} /><div key={24} style={{
        position: "absolute",
        left: "672px",
        top: "345.6px",
        width: "566.4px",
        height: "24px",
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
          fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Special Access Programs \u2014 Nucleus"}</span></p></div><div key={25} style={{
        position: "absolute",
        left: "672px",
        top: "382.44px",
        width: "566.4px",
        height: "31.68px",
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
            color: "#99AABB"
          }}>{"Dark mission receipts, operator testimony chains, data release authorization receipts \u2014 all cryptographically verified."}</span></p></div><div key={26} style={{
        position: "absolute",
        left: "662.4px",
        top: "480px",
        width: "585.6px",
        height: "81.6px",
        boxSizing: "border-box",
        backgroundColor: "#0A2240",
        border: "1px solid #112233"
      }} /><div key={27} style={{
        position: "absolute",
        left: "662.4px",
        top: "480px",
        width: "4.8px",
        height: "65.28px",
        boxSizing: "border-box",
        backgroundColor: "#4F7FFF",
        border: "1.33px solid #4F7FFF"
      }} /><div key={28} style={{
        position: "absolute",
        left: "672px",
        top: "484.8px",
        width: "566.4px",
        height: "24px",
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
          fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(20pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#FFFFFF"
          }}>{"Space & Orbital \u2014 Nucleus"}</span></p></div><div key={29} style={{
        position: "absolute",
        left: "672px",
        top: "521.17px",
        width: "566.4px",
        height: "31.68px",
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
            color: "#99AABB"
          }}>{"Satellite relay node governance, orbital reconvergence receipts, chain-of-custody for orbital platform operations."}</span></p></div><div key={30} style={{
        position: "absolute",
        left: "350.4px",
        top: "561.69px",
        width: "585.6px",
        height: "72px",
        boxSizing: "border-box",
        backgroundColor: "#081828",
        border: "1px solid #4F7FFF"
      }} /><div key={31} style={{
        position: "absolute",
        left: "378.16px",
        top: "567.25px",
        width: "547.2px",
        height: "57.6px",
        boxSizing: "border-box",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "4.8px 9.6px 4.8px 9.6px",
        wordWrap: "break-word"
      }}><p style={{
          textAlign: "left",
          lineHeight: "1.56",
          fontSize: "calc(11pt * var(--pptx-font-scale, 1))",
          marginTop: "0",
          marginBottom: "0"
        }}><span style={{
            fontSize: "calc(11pt * var(--pptx-font-scale, 1))",
            fontFamily: "'Inter', sans-serif",
            fontWeight: "700",
            color: "#4F7FFF"
          }}>{"$2.5B+ federal AI contract market growing 25%/year \u2014 Guardian Posse is the only RTOS-native governance vendor."}</span></p></div><div key={32} style={{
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
          }}>{"CONFIDENTIAL \u2014 GUARDIAN POSSE LLC \u2014 2026"}</span></p></div><div key={33} style={{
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
          }}>{"15 / 20"}</span></p></div><img key={34} src={img_1} alt="guardian-posse-logo.png" style={{
        position: "absolute",
        left: "26.88px",
        top: "15.36px",
        width: "30.72px",
        height: "30.72px",
        boxSizing: "border-box",
        objectFit: "fill"
      }} /></div></div>;
};
export default Slide15;
