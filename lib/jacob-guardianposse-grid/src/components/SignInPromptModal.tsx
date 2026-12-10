import { useState, useEffect } from "react";
import { useUser, useClerk } from "@clerk/react";
import { X, LogIn, UserPlus } from "lucide-react";

const DISMISSED_KEY = "gp_signin_prompted_ab";

export function SignInPromptModal() {
  const { isSignedIn, isLoaded } = useUser();
  const { openSignIn, openSignUp } = useClerk();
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
    <div className="fixed bottom-6 left-6 z-50 max-w-sm w-full shadow-2xl rounded-2xl border border-white/10 bg-[hsl(211_60%_12%)] p-5 flex flex-col gap-3 animate-in slide-in-from-bottom-4 duration-300">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-white">Sign in to personalize</p>
          <p className="text-xs text-white/60 leading-relaxed">Save your session, unlock tailored insights, and help us improve the platform for your use case.</p>
        </div>
        <button onClick={dismiss} className="shrink-0 text-white/40 hover:text-white transition-colors mt-0.5" aria-label="Dismiss">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex gap-2">
        <button
          onClick={() => { openSignUp({}); dismiss(); }}
          className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-[hsl(186_100%_50%)] hover:bg-[hsl(186_100%_45%)] text-[hsl(211_76%_10%)] font-semibold text-sm py-2 transition-colors"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Create account
        </button>
        <button
          onClick={() => { openSignIn({}); dismiss(); }}
          className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-white/15 text-white/60 hover:text-white text-sm py-2 transition-colors"
        >
          <LogIn className="w-3.5 h-3.5" />
          Sign in
        </button>
      </div>
    </div>
  );
}
