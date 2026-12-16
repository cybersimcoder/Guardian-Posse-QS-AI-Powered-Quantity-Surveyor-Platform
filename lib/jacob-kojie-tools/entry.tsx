import "./src/index.css";
import "@workspace/brand-tokens/pcm-theme.css";
import { initPostHog } from "./src/lib/analytics";
initPostHog();
import { JacobEngineeringLocale } from "./locale";
import App from "./src/App";

export default function JacobEngineering() {
  return <JacobEngineeringLocale><App /></JacobEngineeringLocale>;
}
