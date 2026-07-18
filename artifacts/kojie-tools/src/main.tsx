import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import "./lib/i18n";
import { initPostHog } from "./lib/analytics";
initPostHog();

createRoot(document.getElementById("root")!).render(<App />);
