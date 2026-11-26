import { Component, Suspense, lazy, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";

const previews = import.meta.glob<{ default?: React.ComponentType; [key: string]: unknown }>(
  "./components/mockups/**/*.tsx",
);
const selected = location.pathname.split("/preview/")[1]?.replace(/\/$/, "");
const file = `./components/mockups/${selected}.tsx`;
const load = previews[file];
const Preview = load ? lazy(async () => {
  const module = await load();
  const name = selected?.split("/").pop() ?? "";
  return { default: (module.default ?? module[name]) as React.ComponentType };
}) : null;

class PreviewBoundary extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: "" };
  static getDerivedStateFromError(error: Error) { return { error: error.message }; }
  render() {
    if (this.state.error) return <main style={{ padding: 32 }}>Preview error: {this.state.error}</main>;
    return this.props.children;
  }
}

createRoot(document.getElementById("root")!).render(
  <PreviewBoundary>
    <Suspense fallback={<main style={{ padding: 32 }}>Loading design preview…</main>}>
      {Preview ? <Preview /> : <main style={{ padding: 32 }}>Design preview is being prepared.</main>}
    </Suspense>
  </PreviewBoundary>,
);
