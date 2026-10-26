import { useEffect } from "react";
import { resolveHubUrl } from "@/lib/hubUrl";

/** Full navigation is required: the destination belongs to a sibling app. */
export function legacyGovernanceDestination(path: string): string | null {
  return path === "/zeroclaw-compliance"
    ? "/ai-governance-evidence/zeroclaw-compliance"
    : null;
}

const navigate = (url: string) => window.location.replace(url);

export default function GovernanceLegacyRedirect({ destination, replace = navigate }: {
  destination: string;
  replace?: (url: string) => void;
}) {
  const url = resolveHubUrl(destination);
  useEffect(() => { replace(url); }, [url, replace]);
  return <main className="mx-auto max-w-xl p-8">
    <h1 className="text-xl font-semibold">Opening AI Governance Evidence</h1>
    <p className="mt-3">Your existing sign-in and access checks apply in the destination app.</p>
    <a className="mt-4 inline-block underline" href={url}>Continue to the requested governance page</a>
  </main>;
}
