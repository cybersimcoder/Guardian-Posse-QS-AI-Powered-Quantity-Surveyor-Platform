import { createRoot } from "react-dom/client";
import { ThemeProvider } from "next-themes";
import App from "./App";
import "./index.css";
import "./lib/i18n";
import { installDemoFetchInterceptor } from "./lib/demo-api";
import { initPostHog } from "./lib/analytics";

// Install once. The interceptor is dormant until sessionStorage.gqs_demo_mode
// is set to "1" (PaywallGate does this when ?demo=1 is in the URL or the user
// clicks a demo CTA), at which point every /api/* call is served from a canned
// Elk Creek fixture instead of hitting the JWT-protected backend.
installDemoFetchInterceptor();
initPostHog();

createRoot(document.getElementById("root")!).render(
  <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} storageKey="gqs_theme">
    <App />
  </ThemeProvider>
);
