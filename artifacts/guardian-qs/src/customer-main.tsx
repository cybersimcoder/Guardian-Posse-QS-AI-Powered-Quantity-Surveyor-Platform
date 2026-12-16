// Separate entry: intentionally no App, legacy initialization, analytics or demo imports.
import { createRoot } from "react-dom/client";
import CustomerReleaseRoot from "./components/CustomerReleaseRoot";
import "./customer-release.css";

const mount = document.getElementById("root");
if (!mount) throw new Error("Customer document mount is unavailable");
createRoot(mount).render(<CustomerReleaseRoot input={import.meta.env} origin={window.location.origin} />);
