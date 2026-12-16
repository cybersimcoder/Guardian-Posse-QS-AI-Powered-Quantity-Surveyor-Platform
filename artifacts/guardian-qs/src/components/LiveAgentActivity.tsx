import { useAuth } from "@/lib/authContext";
import { useLiveAgentActivity } from "@/hooks/use-live-agent-activity";
import { LiveAgentActivityView } from "./LiveAgentActivityView";

function SessionActivity() {
  return <LiveAgentActivityView {...useLiveAgentActivity()} />;
}

/** No public activity reads; remount controls and clear presentation on identity changes. */
export function LiveAgentActivity() {
  const auth = useAuth();
  if (!auth.isLoaded || !auth.isSignedIn) return null;
  const identity = JSON.stringify([auth.authSource, auth.userId, auth.apiSessionIdentity, auth.apiSessionEpoch]);
  return <SessionActivity key={identity} />;
}
