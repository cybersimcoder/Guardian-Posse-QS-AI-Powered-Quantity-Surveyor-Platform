import { createContext, useContext, useState, type ReactNode, type AnchorHTMLAttributes } from "react";

const Context = createContext({
  location: "/app/morning-brief",
  navigate: (_path: string) => {},
  notice: "Isolated preview · synthetic account · no live recruiting data",
  notify: (_message: string) => {},
});
export function PreviewEnvironment({ children }: { children: ReactNode }) {
  const [location, navigate] = useState("/app/morning-brief");
  const [notice, notify] = useState("Isolated preview · synthetic account · no live recruiting data");
  return <Context.Provider value={{ location, navigate, notice, notify }}>
    <div onClickCapture={event => {
      const anchor = (event.target as HTMLElement).closest("a");
      if (!anchor) return;
      if (anchor.getAttribute("href")?.startsWith("/talent-scout/")) {
        event.preventDefault();
        navigate(anchor.getAttribute("href")!.replace(/^\/talent-scout/, ""));
      } else if (anchor.href.startsWith("https:")) {
        event.preventDefault(); notify("Preview only. External navigation was not opened.");
      }
    }}>{children}</div>
  </Context.Provider>;
}
export function useLocation(): [string, (path: string) => void] {
  const { location, navigate } = useContext(Context);
  return [location, navigate];
}
export function Link({ href = "#", children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const [, navigate] = useLocation();
  return <a {...props} href={href} onClick={event => { event.preventDefault(); navigate(href); }}>{children}</a>;
}
export function useClerk() {
  const { notify } = useContext(Context);
  return { signOut: (_options?: unknown) => notify("Preview only. No real account was signed out.") };
}
export const useSession = () => ({ email: "Synthetic preview account", isAdmin: false });
export const clearSession = () => {};
export const useAppTheme = () => {};
export function PreviewContent() {
  const { location, notice } = useContext(Context);
  return <section className="py-8">
    <p className="text-xs text-muted-foreground mb-8" role="status">{notice}</p>
    <h1 className="text-3xl font-brand mb-3">{location === "/app/morning-brief" ? "Morning Brief" : "Existing tool destination"}</h1>
    <p className="text-muted-foreground">The surrounding workspace is extracted from the existing app. Page records and services are deliberately not loaded.</p>
    <p className="font-mono text-sm mt-6">{location}</p>
  </section>;
}
