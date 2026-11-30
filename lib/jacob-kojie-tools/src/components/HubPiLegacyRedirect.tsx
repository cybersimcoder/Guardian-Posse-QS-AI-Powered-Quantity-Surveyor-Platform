import { useEffect } from "react";
import { guardianBrowserDestination, HubToolLink, QS_ORIGIN_KEY } from "@workspace/brand-tokens/hub-navigation";

export default function HubPiLegacyRedirect({ destination }: { destination: string }) {
  let origin = "";
  try { origin = localStorage.getItem(QS_ORIGIN_KEY) ?? ""; } catch { /* Launcher configuration may still resolve it. */ }
  const target = guardianBrowserDestination(destination, origin);
  useEffect(() => {
    if (target && new URL(target, window.location.origin).href !== window.location.href) {
      // Do not carry bearer URLs or legacy query tokens into another origin.
      window.location.replace(target);
    }
  }, [target]);
  return <main className="min-h-screen bg-[#06182b] p-8 text-white">
    <h1 className="mb-4 text-2xl font-bold">Pi tools are now in Guardian Posse Hub</h1>
    <p className="mb-4">The Hub keeps its own sign-in, device ownership and authorization checks. No credentials or device authority are transferred.</p>
    <HubToolLink href={destination} className="text-cyan-300 underline">Continue to the Hub tool</HubToolLink>
  </main>;
}
