import { createElement as h, useEffect, useState } from "react";
import QRCode from "qrcode";

/**
 * Renders an offline, locally-generated QR code for an `otpauth://` TOTP URI.
 * Never contacts any external service — safe for air-gapped Hubs and CUI workflows.
 */
export function OtpAuthQrCode({
  uri,
  size = 200,
  label = "Authenticator setup QR code",
}: {
  uri: string;
  size?: number;
  label?: string;
}) {
  const [svgDataUrl, setSvgDataUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    if (!uri || !uri.startsWith("otpauth://")) {
      setSvgDataUrl(null);
      return;
    }
    QRCode.toString(uri, {
      type: "svg",
      errorCorrectionLevel: "M",
      margin: 2,
      width: size,
      color: { dark: "#000000", light: "#ffffff" },
    })
      .then((svg) => {
        if (!active) return;
        setSvgDataUrl(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
      })
      .catch(() => {
        if (!active) return;
        setSvgDataUrl(null);
        setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [uri, size]);

  if (!uri || !uri.startsWith("otpauth://") || failed) return null;

  return h(
    "div",
    {
      style: {
        display: "inline-flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 6,
        padding: 12,
        background: "#ffffff",
        borderRadius: 8,
        border: "1px solid #cbd5e1",
      },
    },
    svgDataUrl
      ? h("img", {
          src: svgDataUrl,
          alt: label,
          width: size,
          height: size,
          style: { display: "block", width: size, height: size },
        })
      : h(
          "div",
          {
            style: {
              width: size,
              height: size,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#334155",
              fontSize: 12,
            },
          },
          "Generating QR code…",
        ),
    h(
      "span",
      { style: { color: "#334155", fontSize: 11, fontFamily: "system-ui" } },
      "Scan with your authenticator app (generated offline)",
    ),
  );
}
