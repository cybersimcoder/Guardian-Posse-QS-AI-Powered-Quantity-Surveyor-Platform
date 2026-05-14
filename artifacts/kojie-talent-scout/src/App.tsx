import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";

import Home from "@/pages/Home";
import Auth from "@/pages/Auth";
import Scouts from "@/pages/app/Scouts";
import Inbox from "@/pages/app/Inbox";
import Sources from "@/pages/app/Sources";
import Feedback from "@/pages/app/Feedback";
import { useSession, clearSession } from "@/lib/auth";

const queryClient = new QueryClient();

function Protected({ children }: { children: React.ReactNode }) {
  const session = useSession();
  if (!session) return <Redirect to="/auth" />;
  // Talent Scout is admin-only during early access. A non-admin token (which
  // /auth/verify-otp will issue for any verified email) must NOT unlock /app/*.
  if (!session.isAdmin) {
    clearSession();
    return <Redirect to="/auth" />;
  }
  return <>{children}</>;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/auth" component={Auth} />
      <Route path="/app">{() => <Protected><Scouts /></Protected>}</Route>
      <Route path="/app/scouts">{() => <Protected><Scouts /></Protected>}</Route>
      <Route path="/app/inbox">{() => <Protected><Inbox /></Protected>}</Route>
      <Route path="/app/sources">{() => <Protected><Sources /></Protected>}</Route>
      <Route path="/app/feedback">{() => <Protected><Feedback /></Protected>}</Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
