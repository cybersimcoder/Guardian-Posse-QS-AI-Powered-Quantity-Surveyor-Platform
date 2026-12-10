import "./_group.css";
import htmlSource from "./_desktop-native.html?raw";
import cssSource from "./_desktop-native.css?raw";
import type { MouseEvent } from "react";

function createDisconnectedDocument() {
  const nativeAssets = "/__mockup/native-baseline/";
  const disabledControls = (html: string) =>
    html.replace(/<(button|input|select|textarea)\b([^>]*)>/gi, (tag, element: string, attrs: string) =>
      /\bdisabled(?:\s|=|$)/i.test(attrs) ? tag : `<${element}${attrs} disabled>`,
    );

  return disabledControls(htmlSource)
    .replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*\/?>/i, "")
    .replace(/<link rel="stylesheet" href="\.\/style\.css"\s*\/?>/i, `<style>${cssSource}</style>`)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<script\b[^>]*\/?>/gi, "")
    .replaceAll("./assets/jacob-nuclear.webp", `${nativeAssets}jacob-nuclear.webp`)
    .replace('<span id="binary-badge" class="badge neutral">Native desktop app</span>', '<span id="binary-badge" class="badge neutral">Source-only · disconnected preview</span>')
    .replace("</head>", '<style>.baseline-banner{padding:9px 42px;background:#422f10;color:#ffe4a3;border-bottom:1px solid #8b6b2d;font:700 11px/1.4 Inter,ui-sans-serif,sans-serif;letter-spacing:.08em}</style></head>')
    .replace("<body>", '<body><div class="baseline-banner" role="note">SOURCE-ONLY DISCONNECTED PREVIEW — native actions, scripts, network and device bridges are disabled.</div>');
}

const disconnectedDocument = createDisconnectedDocument();

export function DesktopCurrent() {
  return (
    <main className="jacob-desktop-source-preview" aria-label="Jacob native desktop source-only preview">
      <iframe
        title="Source-only disconnected Jacob desktop baseline"
        srcDoc={disconnectedDocument}
        sandbox=""
        style={{ display: "block", width: "100%", minWidth: 980, height: "calc(100vh - 24px)", border: 0, background: "#07100f" }}
      />
    </main>
  );
}
