import { useState, type FormEvent } from "react";
import { api, setToken, ApiError, type MpsUser } from "../lib/api";
import { Clock } from "lucide-react";

interface Props { onSignedIn: (user: MpsUser) => void }

export function SignIn({ onSignedIn }: Props) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  // Role is intentionally not user-selectable. The server forces `employee`
  // unless the email is in the bootstrap admin allowlist (MPS_ADMIN_EMAILS).
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = mode === "signin"
        ? await api.signin({ email, password })
        : await api.signup({ email, password, name: name || email.split("@")[0], role: "employee" });
      setToken(res.token);
      onSignedIn(res.user);
    } catch (e: any) {
      setErr(e instanceof ApiError ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="mps-card w-full max-w-md p-8">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-violet-900/40">
            <Clock className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">MPS Time Tracker</h1>
            <p className="text-xs text-violet-300/80">{mode === "signin" ? "Sign in to your account" : "Create your account"}</p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4 mt-6">
          {mode === "signup" && (
            <div>
              <label className="mps-label">Full name</label>
              <input
                className="mps-input"
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Jane Doe"
                required
              />
            </div>
          )}
          <div>
            <label className="mps-label">Email</label>
            <input
              className="mps-input"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              autoComplete="email"
            />
          </div>
          <div>
            <label className="mps-label">Password</label>
            <input
              className="mps-input"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              minLength={6}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
            />
          </div>

          {err && (
            <div className="text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
              {err}
            </div>
          )}

          <button type="submit" disabled={busy} className="mps-btn mps-btn-primary w-full">
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
          </button>

          <button type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setErr(null); }}
            className="block w-full text-center text-sm text-violet-300 hover:text-violet-200">
            {mode === "signin" ? "Need an account? Sign up" : "Already have an account? Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
