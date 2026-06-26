import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";

import Home from "@/pages/Home";
import Auth from "@/pages/Auth";
import Jobs from "@/pages/Jobs";
import Legal from "@/pages/legal";
import Match from "@/pages/Match";
import Vertical from "@/pages/Vertical";
import Bundle from "@/pages/Bundle";
import HowItWorks from "@/pages/HowItWorks";
import Scouts from "@/pages/app/Scouts";
import ScoutDetail from "@/pages/app/ScoutDetail";
import Inbox from "@/pages/app/Inbox";
import Sources from "@/pages/app/Sources";
import Feedback from "@/pages/app/Feedback";
import Finder from "@/pages/app/Finder";
import Pipeline from "@/pages/app/Pipeline";
import ResumeVault from "@/pages/app/ResumeVault";
import Scorecard from "@/pages/app/Scorecard";
import Calls from "@/pages/app/Calls";
import MoodBoards from "@/pages/app/MoodBoards";
import MoodBoard from "@/pages/app/MoodBoard";
import { useSession, clearSession } from "@/lib/auth";

const queryClient = new QueryClient();

function Protected({ children }: { children: React.ReactNode }) {
  const session = useSession();
  // Preserve the path the user was trying to reach so /auth can bounce them
  // back after sign-in (e.g. /jobs "Find people" → /app/finder via /auth).
  const buildAuthRedirect = () => {
    if (typeof window === "undefined") return "/auth";
    const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
    const next = window.location.pathname.replace(base, "") + window.location.search;
    if (!next || next === "/auth") return "/auth";
    return `/auth?next=${encodeURIComponent(next)}`;
  };
  if (!session) return <Redirect to={buildAuthRedirect()} />;
  // Talent Scout is admin-only during early access. A non-admin token (which
  // /auth/verify-otp will issue for any verified email) must NOT unlock /app/*.
  if (!session.isAdmin) {
    clearSession();
    return <Redirect to={buildAuthRedirect()} />;
  }
  return <>{children}</>;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/auth" component={Auth} />
      <Route path="/jobs" component={Jobs} />
      <Route path="/match" component={Match} />
      <Route path="/legal" component={Legal} />
      <Route path="/vertical/:slug">{(params) => <Vertical slug={params.slug} />}</Route>
      <Route path="/compliance-and-cleared-hiring" component={Bundle} />
      <Route path="/bundle" component={Bundle} />
      <Route path="/how-it-works" component={HowItWorks} />
      <Route path="/app">{() => <Protected><Scouts /></Protected>}</Route>
      <Route path="/app/scouts">{() => <Protected><Scouts /></Protected>}</Route>
      <Route path="/app/scouts/:id">{(params) => <Protected><ScoutDetail id={Number(params.id)} /></Protected>}</Route>
      <Route path="/app/inbox">{() => <Protected><Inbox /></Protected>}</Route>
      <Route path="/app/sources">{() => <Protected><Sources /></Protected>}</Route>
      <Route path="/app/feedback">{() => <Protected><Feedback /></Protected>}</Route>
      <Route path="/app/finder">{() => <Protected><Finder /></Protected>}</Route>
      <Route path="/app/pipeline">{() => <Protected><Pipeline /></Protected>}</Route>
      <Route path="/app/vault">{() => <Protected><ResumeVault /></Protected>}</Route>
      <Route path="/app/scorecard">{() => <Protected><Scorecard /></Protected>}</Route>
      <Route path="/app/calls">{() => <Protected><Calls /></Protected>}</Route>
      <Route path="/app/mood-boards">{() => <Protected><MoodBoards /></Protected>}</Route>
      <Route path="/app/mood-boards/:id">{(params) => <Protected><MoodBoard id={Number(params.id)} /></Protected>}</Route>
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
