import { Clock, LogOut } from "lucide-react";
import { useClerk } from "@clerk/react";
import type { MpsUser } from "../lib/api";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

interface Props {
  user: MpsUser;
  view: "employee" | "admin";
  setView: (v: "employee" | "admin") => void;
  canSwitch: boolean;
}

export function Header({ user, view, setView, canSwitch }: Props) {
  const { signOut } = useClerk();
  return (
    <header className="border-b border-white/5 backdrop-blur-md bg-black/20 sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-violet-900/40">
            <Clock className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white leading-tight">MPS Time Tracker</h1>
            <p className="text-[10px] uppercase tracking-[0.18em] text-violet-300/60 leading-tight font-mono">Shift ontology · clock · payroll</p>
            <p className="text-xs text-violet-300/70 leading-tight">{user.name} · {user.role}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canSwitch && (
            <div className="flex rounded-lg overflow-hidden border border-white/10">
              <button onClick={() => setView("employee")}
                className={`px-3 py-1.5 text-xs font-semibold ${view === "employee" ? "bg-violet-600 text-white" : "text-violet-200 hover:bg-white/5"}`}>
                My Timer
              </button>
              <button onClick={() => setView("admin")}
                className={`px-3 py-1.5 text-xs font-semibold ${view === "admin" ? "bg-violet-600 text-white" : "text-violet-200 hover:bg-white/5"}`}>
                Admin
              </button>
            </div>
          )}
          <button
            onClick={() => signOut({ redirectUrl: basePath || "/" })}
            className="mps-btn mps-btn-ghost !py-1.5 !px-3 !text-xs"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
