// Suppress the benign "ResizeObserver loop" browser notification that Chrome
// desktop fires when canvas/layout changes happen inside a ResizeObserver
// callback. This is not an application error — it means some observations were
// deferred to the next animation frame, which is harmless. Without this guard
// Vite's runtime-error-plugin catches it as "(unknown runtime error)" and
// blocks the page with an overlay on desktop Chrome.
if (typeof window !== "undefined") {
  const _origOnerror = window.onerror;
  window.onerror = (msg, ...rest) => {
    if (typeof msg === "string" && msg.includes("ResizeObserver loop")) return true;
    return _origOnerror ? _origOnerror.call(window, msg, ...rest) : false;
  };
  window.addEventListener("error", (e) => {
    if (e.message?.includes("ResizeObserver loop")) e.stopImmediatePropagation();
  }, true);
}

import { createRoot } from "react-dom/client";
import { ThemeProvider } from "next-themes";
import App from "./App";
import "./index.css";
import "./lib/i18n";
import { installDemoFetchInterceptor } from "./lib/demo-api";
import { initPostHog } from "./lib/analytics";
import { captureIncomingProjectIntent } from "./lib/startProjectIntent";

// Install once. The interceptor is dormant until sessionStorage.gqs_demo_mode
// is set to "1" (PaywallGate does this when ?demo=1 is in the URL or the user
// clicks a demo CTA), at which point every /api/* call is served from a canned
// Elk Creek fixture instead of hitting the JWT-protected backend.
// A real customer workspace must never answer API requests with demo fixtures.
// Invalid customer selectors also stay free of demo/analytics startup effects.
if ((import.meta.env.VITE_GP_CUSTOMER_WORKSPACE === undefined ||
     import.meta.env.VITE_GP_CUSTOMER_WORKSPACE === "0") &&
    (import.meta.env.VITE_GP_MULTI_APP_PRODUCTION_AUTH === undefined ||
     import.meta.env.VITE_GP_MULTI_APP_PRODUCTION_AUTH === "0")) {
  installDemoFetchInterceptor();
  initPostHog();
}

captureIncomingProjectIntent(window.location.pathname, window.location.search);
createRoot(document.getElementById("root")!).render(
  <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} storageKey="gqs_theme">
    <App />
  </ThemeProvider>
);
