import { createRoot } from "react-dom/client";
import { sandboxEnabled } from "./model";

const root = createRoot(document.getElementById("oversight-root")!);
if (import.meta.env.DEV && sandboxEnabled(true, import.meta.env.VITE_LSOA_OVERSIGHT_SANDBOX)) {
  void import("./OversightSandbox").then(({ default: OversightSandbox }) => {
    root.render(<OversightSandbox />);
  }).catch(() => {
    root.render(<p role="alert">Sandbox rehearsal could not load. No action was authorized.</p>);
  });
} else {
  root.render(<main><h1>LSOA sandbox is unavailable</h1><p>This development-only fixture entry is disabled. No live adapter or action is available.</p></main>);
}
