import { useState, useEffect } from "react";
import { useUser, useClerk } from "@clerk/react";
import { X, LogIn } from "lucide-react";

const DISMISSED_KEY = "gp_signin_prompted_as";

export function SignInPromptModal() {
  const { isSignedIn, isLoaded } = useUser();
  const { openSignIn } = useClerk();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isLoaded) return;
    if (isSignedIn) return;
    if (sessionStorage.getItem(DISMISSED_KEY)) return;
    const t = setTimeout(() => setVisible(true), 4000);
    return () => clearTimeout(t);
  }, [isLoaded, isSignedIn]);

  function dismiss() {
    sessionStorage.setItem(DISMISSED_KEY, "1");
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 max-w-sm w-full shadow-2xl rounded-2xl border border-border bg-card p-5 flex flex-col gap-3 animate-in slide-in-from-bottom-4 duration-300">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-foreground">Sign in to personalize</p>
          <p className="text-xs text-muted-foreground leading-relaxed">All calculators stay free. Sign in to save your session and enable personalized insights across tools.</p>
        </div>
        <button onClick={dismiss} className="shrink-0 text-muted-foreground hover:text-foreground transition-colors mt-0.5" aria-label="Dismiss">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex gap-2">
        <button
          onClick={() => { openSignIn({}); dismiss(); }}
          className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm py-2 transition-colors"
        >
          <LogIn className="w-3.5 h-3.5" />
          Sign in
        </button>
        <button
          onClick={dismiss}
          className="flex-1 rounded-lg border border-border text-muted-foreground hover:text-foreground text-sm py-2 transition-colors"
        >
          Continue browsing
        </button>
      </div>
    </div>
  );
}
