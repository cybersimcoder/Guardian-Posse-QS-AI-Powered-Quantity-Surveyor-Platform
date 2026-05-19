import { useState } from "react";
import type { MpsUser, MpsEmployee } from "../lib/api";
import { Header } from "../components/Header";
import { EmployeeView } from "../components/EmployeeView";
import { AdminView } from "../components/AdminView";

interface Props {
  user: MpsUser;
  employee: MpsEmployee | null;
}

export function Dashboard({ user, employee }: Props) {
  const isAdmin = user.role === "admin";
  const [view, setView] = useState<"employee" | "admin">(isAdmin ? "admin" : "employee");

  return (
    <div className="min-h-screen">
      <Header user={user} view={view} setView={setView} canSwitch={isAdmin} />
      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {view === "admin" && isAdmin
          ? <AdminView />
          : <EmployeeView user={user} employee={employee} />}
      </main>
    </div>
  );
}
