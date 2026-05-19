import { useEffect, useState } from "react";
import { api, getToken, setToken, type MpsUser, type MpsEmployee } from "./lib/api";
import { SignIn } from "./pages/SignIn";
import { Dashboard } from "./pages/Dashboard";

export default function App() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<MpsUser | null>(null);
  const [employee, setEmployee] = useState<MpsEmployee | null>(null);

  useEffect(() => {
    const token = getToken();
    if (!token) { setLoading(false); return; }
    api.me().then(d => {
      setUser(d.user);
      setEmployee(d.employee);
    }).catch(() => {
      setToken(null);
    }).finally(() => setLoading(false));
  }, []);

  function handleSignIn(u: MpsUser) {
    setUser(u);
    api.me().then(d => setEmployee(d.employee)).catch(() => {});
  }

  function handleSignOut() {
    setToken(null);
    setUser(null);
    setEmployee(null);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-violet-200 text-sm">Loading…</div>
      </div>
    );
  }

  if (!user) return <SignIn onSignedIn={handleSignIn} />;
  return <Dashboard user={user} employee={employee} onSignOut={handleSignOut} />;
}
