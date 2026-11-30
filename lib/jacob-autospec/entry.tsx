import "./src/index.css";
import { I18nextProvider } from "react-i18next";
import i18n from "./src/lib/i18n";
import App from "./src/App";

export default function JacobAutomation() {
  return <I18nextProvider i18n={i18n}><App /></I18nextProvider>;
}
