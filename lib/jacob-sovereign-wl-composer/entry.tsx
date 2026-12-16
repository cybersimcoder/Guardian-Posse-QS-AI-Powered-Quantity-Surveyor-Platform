import "./src/index.css";
import "../../lib/brand-tokens/src/forest-chrome.css";
import App from "./src/App";
import { AppearanceProvider } from "./src/components/layout/appearance";
import { ErrorBoundary } from "./src/components/error-boundary";

export default function JacobCustomerWorkspaces() {
  return <AppearanceProvider><ErrorBoundary><App /></ErrorBoundary></AppearanceProvider>;
}
