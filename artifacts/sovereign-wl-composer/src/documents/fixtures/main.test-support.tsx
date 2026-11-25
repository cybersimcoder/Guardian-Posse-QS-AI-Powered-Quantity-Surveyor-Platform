// Test-only shell, explicitly replacing the identity SDK, not the product UI.
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import DocumentWorkspace from "../DocumentWorkspace";
import "../documents.css";
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}><DocumentWorkspace /></QueryClientProvider>,
);
