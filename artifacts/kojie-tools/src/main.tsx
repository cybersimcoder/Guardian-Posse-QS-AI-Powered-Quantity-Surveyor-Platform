import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import "@workspace/brand-tokens/pcm-theme.css";
import "./lib/i18n";
import { initPostHog } from "./lib/analytics";
initPostHog();

document.documentElement.classList.add("gp-pcm-theme");
createRoot(document.getElementById("root")!).render(<App />);
