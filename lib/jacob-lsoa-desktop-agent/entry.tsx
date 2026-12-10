import "./src/index.css";
import App from "./src/App";
import { ErrorBoundary } from "./src/components/error-boundary";

export default function JacobDesktopCompanion() {
  return <ErrorBoundary><App /></ErrorBoundary>;
}
